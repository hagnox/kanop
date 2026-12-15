#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Builds the release of the version in pom.xml, from the repository root, into target/release:
#   kanop-<version>.tar.gz and kanop-<version>.zip, nothing else: folder kanop-<version>/ with bin/kanop,
#     bin/kanop.cmd, lib/kanop.jar, config/kanop.env.example, cli/kanop-cli-<version>.tgz (the command line
#     client, for npm install -g), README.md, LICENSE and THIRD-PARTY-NOTICES.md
# and the Docker image <image>:<version>, also tagged <major>.<minor> and <major> for a version without a
# pre-release suffix, with the OCI labels version, revision, created, source and licenses.
# Needs bash with GNU tar and touch (Linux, Git Bash), git, JDK 25 (java, jar), Maven, Node.js 24
# or later (npm) and Docker.
#
# Usage: scripts/release-build.sh [--skip-tests] [--image NAME] [--expect-version X.Y.Z]
#                                 [--push --platforms linux/amd64,linux/arm64]
# --push sends the image tags to the registry of NAME instead of loading the image locally (CI only).
set -euo pipefail

cd "$(dirname "$0")/.."

image=kanop
skip_tests=false
expect_version=
push=false
platforms=
while [ $# -gt 0 ]; do
  case "$1" in
    --skip-tests) skip_tests=true ;;
    --image) image=$2; shift ;;
    --expect-version) expect_version=$2; shift ;;
    --push) push=true ;;
    --platforms) platforms=$2; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

fail() { echo "release-build: $*" >&2; exit 1; }

version=$(sed -n '/<artifactId>kanop-parent<\/artifactId>/{n;s/.*<version>\(.*\)<\/version>.*/\1/p;}' pom.xml)
[[ $version =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z.-]+)?$ ]] \
  || fail "the version in pom.xml is not a release version (x.y.z[-pre]): '$version'"
major=${BASH_REMATCH[1]}
minor=${BASH_REMATCH[2]}
prerelease=${BASH_REMATCH[4]}
if [ -n "$expect_version" ] && [ "$expect_version" != "$version" ]; then
  fail "the tag asks for $expect_version but pom.xml says $version"
fi
cli_version=$(node -p "require('./cli/package.json').version")
[ "$cli_version" = "$version" ] || fail "cli/package.json says $cli_version but pom.xml says $version"

if $push && [ -z "$platforms" ]; then
  fail "--push needs --platforms"
fi

revision=$(git rev-parse HEAD)
git diff --quiet HEAD -- || revision="$revision-dirty"
created=$(git log -1 --format=%cI)
if [ -z "${KANOP_SOURCE_URL:-}" ] && ! git remote get-url origin > /dev/null 2>&1; then
  fail "no origin remote: set KANOP_SOURCE_URL to the web address of the repository"
fi
# Credentials of the remote URL must not end up in an image label.
source_url=${KANOP_SOURCE_URL:-$(git remote get-url origin | sed -E \
  -e 's#^(ssh://)?git@([^:/]+)[:/]#https://\2/#' -e 's#^(https?://)[^/@]*@#\1#' -e 's#\.git$##')}

maven_args=(-B clean install)
if $skip_tests; then
  maven_args+=(-DskipTests)
fi
mvn "${maven_args[@]}"

jar=backend/target/kanop-backend-$version.jar
[ -f "$jar" ] || fail "$jar was not built"

out=target/release
rm -rf "$out"
mkdir -p "$out"

# The archives get the commit time on every entry and fixed modes, so the same commit gives the same tar.gz;
# the zip also depends on the time zone of the build (UTC in CI).
epoch=$(git log -1 --format=%ct)
name=kanop-$version
stage=target/release-stage
rm -rf "$stage"
mkdir -p "$stage/$name/bin" "$stage/$name/lib" "$stage/$name/config" "$stage/$name/cli"
(
  cd cli
  npm ci --no-audit --no-fund
  $skip_tests || npm test
  npm run build
  # npm pack adds a LICENSE found next to package.json; the file lives at the repository root only.
  cp ../LICENSE LICENSE
  trap 'rm -f LICENSE' EXIT
  npm pack --pack-destination "../$stage/$name/cli"
)
[ -f "$stage/$name/cli/kanop-cli-$version.tgz" ] || fail "npm pack did not write kanop-cli-$version.tgz"
cp packaging/bin/kanop packaging/bin/kanop.cmd "$stage/$name/bin/"
cp "$jar" "$stage/$name/lib/kanop.jar"
cp packaging/config/kanop.env.example "$stage/$name/config/"
cp LICENSE THIRD-PARTY-NOTICES.md "$stage/$name/"
sed "s/<version>/$version/g" packaging/README.md > "$stage/$name/README.md"
find "$stage" -exec touch -d "@$epoch" {} +

tar_common=(--no-recursion --owner=0 --group=0 --numeric-owner --mtime="@$epoch" --format=ustar)
(
  cd "$stage"
  mapfile -t executables < <( (find "$name" -type d; echo "$name/bin/kanop") | LC_ALL=C sort)
  mapfile -t files < <(find "$name" -type f ! -path "$name/bin/kanop" | LC_ALL=C sort)
  tar -cf "../release/$name.tar" "${tar_common[@]}" --mode=0755 "${executables[@]}"
  tar -rf "../release/$name.tar" "${tar_common[@]}" --mode=0644 "${files[@]}"
)
gzip -n -9 -f "$out/$name.tar"
"${JAVA_HOME:+$JAVA_HOME/bin/}jar" --create --no-manifest --file "$out/$name.zip" -C "$stage" "$name"
rm -rf "$stage"

tags=(-t "$image:$version")
if [ -z "$prerelease" ]; then
  tags+=(-t "$image:$major.$minor" -t "$image:$major")
fi
build_args=(
  --build-arg "JAR_FILE=$jar"
  --build-arg "VERSION=$version"
  --build-arg "REVISION=$revision"
  --build-arg "CREATED=$created"
  --build-arg "SOURCE=$source_url"
)
if $push; then
  docker buildx build -f docker/Dockerfile "${build_args[@]}" "${tags[@]}" --platform "$platforms" \
    --provenance=true --sbom=true --push .
else
  docker build -f docker/Dockerfile "${build_args[@]}" "${tags[@]}" .
  docker image inspect "$image:$version" --format '{{json .Config.Labels}}'
fi

echo "release-build: $version ($revision)"
ls -l "$out"
