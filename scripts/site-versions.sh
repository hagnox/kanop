#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-only
# Prepares the sources of every version of the product site, from the repository root, into target/site-versions,
# for docker/site.Dockerfile, which builds them:
#   <slot>/site/ and <slot>/backend/src/test/resources/mcp-tools.json, taken from git for each version
#   slots: one line "<slot> <base>" per version, the root version first
#   versions.json: the list the version select of the site reads, served at /versions.json
#   versions.map: entries of the nginx map that sends /X.Y/ of a version without its own folder (the latest release,
#     releases older than v0.17.0) to the root; any other minor, newer than every release, goes to /next/. Kanop
#     instances link to the docs of their own minor version (KANOP_DOCS_URL), whatever the site holds.
# The latest release goes to the root, each older minor release to /X.Y/ (its latest patch), and --next (default
# HEAD) to /next/. Only tags vX.Y.Z from v0.17.0 are versions: older tags were built for another host and base.
# Pre-release tags are left out. Without such a tag, --next goes to the root and the site has a single version.
# Needs bash, git and GNU tar (Linux, Git Bash).
#
# Usage: scripts/site-versions.sh [--next REF]
set -euo pipefail

cd "$(dirname "$0")/.."

next=HEAD
while [ $# -gt 0 ]; do
  case "$1" in
    --next) next=$2; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

first_version=0.17.0
out=target/site-versions

# Latest patch of each minor release from first_version, oldest first. Tags come sorted, so the last patch seen
# for a minor is its latest.
releases=$(git tag -l 'v*' | sed -n 's/^v\([0-9]*\.[0-9]*\.[0-9]*\)$/\1/p' | sort -V | awk -F. -v first="$first_version" '
  BEGIN { split(first, f, ".") }
  $1 > f[1] || ($1 == f[1] && ($2 > f[2] || ($2 == f[2] && $3 >= f[3]))) {
    minor = $1 "." $2
    if (!(minor in latest)) order[++count] = minor
    latest[minor] = $0
  }
  END { for (i = 1; i <= count; i++) print latest[order[i]] }')

rm -rf "$out"
mkdir -p "$out"

extract() { # <ref> <slot>
  mkdir -p "$out/$2"
  git archive "$1" site backend/src/test/resources/mcp-tools.json | tar -x -C "$out/$2"
}

entries=()
# Every release tag, before v0.17.0 too: those were never built here, their readers get the latest release.
for minor in $(git tag -l 'v*' | sed -n 's/^v\([0-9]*\)\.\([0-9]*\)\.[0-9]*$/\1.\2/p' | sort -uV); do
  echo "~^/${minor//./\\.}/ /;"
done > "$out/versions.map"
if [ -z "$releases" ]; then
  echo "site-versions: no release tag from v$first_version (run git fetch --tags?), $next is the only version" >&2
  extract "$next" root
  echo "root /" > "$out/slots"
  entries+=("{\"id\":\"next\",\"path\":\"/\"}")
  echo "default /;" >> "$out/versions.map"
else
  latest=$(echo "$releases" | tail -n 1)
  latest_minor=${latest%.*}
  extract "v$latest" root
  echo "root /" > "$out/slots"
  extract "$next" next
  echo "next /next/" >> "$out/slots"
  entries+=("{\"id\":\"next\",\"path\":\"/next/\"}" "{\"id\":\"$latest_minor\",\"path\":\"/\"}")
  echo "default /next/;" >> "$out/versions.map"
  for version in $(echo "$releases" | sed '$d' | sort -rV); do
    minor=${version%.*}
    extract "v$version" "$minor"
    echo "$minor /$minor/" >> "$out/slots"
    entries+=("{\"id\":\"$minor\",\"path\":\"/$minor/\"}")
  done
fi

(IFS=,; echo "{\"versions\":[${entries[*]}]}") > "$out/versions.json"
echo "site-versions: $(wc -l < "$out/slots") version(s) in $out"
cat "$out/slots"
