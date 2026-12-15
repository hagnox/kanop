# Kanop

Kanop is a self-hosted project management tool for Scrum and Kanban teams. Use the
backlog to rank stories, plan a sprint and follow tasks on the board. In a Kanban project, move stories
between columns as work progresses. Keep specifications and decisions in the project's **Docs** tab.
The interface is available in English and French, with light and dark themes. Team members can follow
stories, discuss them in comments and receive email notifications.

Ask the built-in assistant about a sprint and review its proposed changes before confirming them.
AI clients connect through MCP. Scripts and CI jobs can use the REST API or the command line client.
Each uses the permissions of the signed-in user. Kanop supports local accounts, OIDC and SAML2.

The product documentation is at [kanop.hagnox.co](https://kanop.hagnox.co/en/).

## Install

Download an archive for Java 25 from the [releases](https://github.com/hagnox/kanop/releases), or use the image
`ghcr.io/hagnox/kanop`, then follow [Getting started](https://kanop.hagnox.co/en/getting-started/). After signing in,
select **Create a sample project** to explore Peetic with a sprint already in progress. Kanop needs
PostgreSQL 16, 17 or 18. [Configuration](https://kanop.hagnox.co/en/administration/configuration/) lists every
setting, and the [production checklist](https://kanop.hagnox.co/en/administration/production-checklist/) covers
what to check before real users arrive.

The rest of this file is for building and developing Kanop. To propose a change, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Stack

- Backend: Java 25, Spring Boot 4.1.2, Spring AI 2.0.2 (MCP server), Spring Security, Flyway
- Frontend: Angular 22.2, Taiga UI 5.31
- Database: PostgreSQL 18 (H2 in PostgreSQL mode for tests)
- Node 26 and npm are installed by Maven into `frontend/target`

You need JDK 25, Maven and Docker (for PostgreSQL, and optionally Mailpit and Keycloak). The Maven build
brings its own Node, but the Angular dev server, the end-to-end tests and the CLI run with the Node.js and npm on
your PATH: install Node 26, the version of the build. The quick start below also needs [Bun](https://bun.sh).

## Build

```bash
git clone https://github.com/hagnox/kanop.git
cd kanop
mvn clean install
```

This builds and tests the frontend, then the backend, and packages the frontend into the backend jar under
`static/`. Add `-DskipTests` to skip both test suites, or `-DfrontBuildType=development` for a development build of
the frontend. The backend tests run more than two thousand Cucumber scenarios, so the full build takes a while; on a
machine short of memory, set `MAVEN_OPTS=-Xmx768m`.

## Run locally

### Quick start

After one root `mvn install` (the backend depends on the `kanop-frontend` module it installs), one command
starts PostgreSQL and Mailpit in Docker, the backend (`mvn spring-boot:run`) and the Angular dev server:

```bash
bun scripts/start-dev.ts
```

Open http://localhost:4200 and sign in with the administrator account printed at startup.
Mailpit is available at http://localhost:8025. The script enables self-registration for test accounts.

By default, the script uses a separate Compose project, `kanop-dev`. It generates database and administrator
passwords on the first run and saves them in `~/.kanop-dev/secrets.json`. If you set `KANOP_DB_PASSWORD`
for the manual setup, the script uses that password and the existing `kanop` database instead.

`Ctrl+C` stops the backend and the dev server; the containers keep running. `bun scripts/start-dev.ts down`
stops and removes the containers and keeps the database. `--jar` runs the packaged jar, `--build` builds it
first, `--no-front` skips the dev server, `--no-mail` skips Mailpit, and `--scripting <dir>` loads scripts from
a folder and reloads them when a file changes. `--help` lists every option.

**Warning** — Resetting permanently deletes the `kanop-dev` database and all its data. To start over,
run `bun scripts/start-dev.ts reset` from the repository root. This also removes the containers. The script keeps
the secrets file. The next start creates the same administrator. `reset` refuses to run while `KANOP_DB_PASSWORD` is set, which would
point the script at the `kanop` project of the manual setup.

### Manual setup

Start PostgreSQL. The compose file refuses to start without a password:

```bash
export KANOP_DB_PASSWORD=change-me
docker compose -f docker/compose.yml up -d
```

Run the application with the same `KANOP_DB_PASSWORD`. Kanop signs its tokens with a key from a PKCS#12 keystore
(`KANOP_JWT_KEYSTORE`, `KANOP_JWT_KEYSTORE_PASSWORD`, alias `kanop`). For development only,
`KANOP_JWT_ALLOW_GENERATED_KEY=true` generates the key in memory instead, and tokens then stop working at each
restart. The first start can create an administrator:

```bash
export KANOP_ADMIN_USERNAME=admin
export KANOP_ADMIN_EMAIL=admin@example.org
export KANOP_ADMIN_PASSWORD=a-password-of-12-chars-or-more
export KANOP_JWT_ALLOW_GENERATED_KEY=true # development only
java -jar backend/target/kanop-backend-0.17.0.jar
```

To run from source instead, keep the same environment variables and run this from the repository root.

```bash
(cd backend && mvn spring-boot:run)
```

The application listens on http://localhost:8080. The administrator is created only while no administrator
exists. Self-registration is off; set `KANOP_REGISTRATION_ENABLED=true` to let others create an account from the
sign-in page.

Cookies are `Secure`, which browsers accept from `http://localhost`. `KANOP_COOKIE_SECURE=false` drops `Secure`
from the session cookie only: the CSRF cookie `__Host-XSRF-TOKEN` keeps it, so a browser that reaches Kanop on
another host name needs HTTPS. For local development, open the UI on `localhost`. `scripts/start-dev.ts` and the e2e
configuration set `KANOP_COOKIE_SECURE=false`.

For frontend work, keep the backend running and start the dev server in `frontend/`:

```bash
npm start
```

It serves http://localhost:4200 and proxies `/api`, `/oauth2`, `/.well-known`, `/mcp` and `/actuator` to
`http://localhost:8080` (`frontend/proxy.conf.json`).

### Development settings

Settings come from `backend/src/main/resources/application.yml` and environment variables. These are the ones
that matter on a development machine; the
[Configuration](https://kanop.hagnox.co/en/administration/configuration/) page of the docs describes all of them.

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_DB_PASSWORD` | Database password | required |
| `KANOP_DB_URL` | JDBC URL | `jdbc:postgresql://localhost:5433/kanop` |
| `KANOP_DB_USER` | Database user | `kanop` |
| `KANOP_PUBLIC_URL` | Public base URL, used in links and token metadata | `http://localhost:8080` |
| `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_PASSWORD`, `KANOP_ADMIN_EMAIL` | Bootstrap administrator | empty (none created) |
| `KANOP_JWT_KEYSTORE`, `KANOP_JWT_KEYSTORE_PASSWORD` | Keystore holding the token signing key (alias `kanop`) | empty |
| `KANOP_JWT_ALLOW_GENERATED_KEY` | Generate an in-memory signing key when no keystore is set | `false` |
| `KANOP_REGISTRATION_ENABLED` | Allow self-registration | `false` |
| `KANOP_COOKIE_SECURE` | Mark the session cookie `Secure` and send HSTS | `true` |
| `SPRING_CONFIG_IMPORT` | Extra configuration file, such as the test identity providers | empty |

OAuth access tokens, used by MCP clients that sign in through the browser, last 15 minutes and come without a
refresh token. Personal access tokens last 30 days unless the user picks another expiry, up to 365 days.

### The prod profile

```bash
java -jar backend/target/kanop-backend-0.17.0.jar --spring.profiles.active=prod
```

`prod` refuses to start without `KANOP_PUBLIC_URL` in `https://` (plain http only on a loopback address), checked
before the database is migrated, and without `KANOP_JWT_KEYSTORE` and `KANOP_JWT_KEYSTORE_PASSWORD`: the generated
key is refused. Cookies stay `Secure` whatever `KANOP_COOKIE_SECURE` says, and the forwarded headers of trusted
proxies are read (`KANOP_FORWARD_HEADERS=none` without a proxy). Serve Kanop behind a reverse proxy that terminates
TLS.

The Docker image (`docker/Dockerfile`, base image pinned by digest, only the jar sent to the builder) always
includes `prod` (`SPRING_PROFILES_INCLUDE=prod`, so `SPRING_PROFILES_ACTIVE=mail` adds a profile without dropping
it), runs as uid 10001 and has a `HEALTHCHECK` on `/actuator/health`:

```bash
docker build -f docker/Dockerfile -t kanop:0.17.0 .
```

### Single sign-on

Local accounts, OIDC and SAML2 can be used together, and all of them resolve to the same Kanop users. The jar
declares no identity provider: the [Single sign-on](https://kanop.hagnox.co/en/administration/sso/) page of the
docs explains how to declare one.

The repository ships a Keycloak test setup (realm `kanop`, OIDC client `kanop`, SAML client for `keycloak-saml`,
users `sso.alice` and `sso.bob`), with its registrations in `docker/keycloak/sso-test.yml`:

```bash
export KC_BOOTSTRAP_ADMIN_USERNAME=admin
export KC_BOOTSTRAP_ADMIN_PASSWORD=change-me
export KANOP_OIDC_CLIENT_SECRET=change-me
export KANOP_KC_USER_PASSWORD=change-me
docker compose -f docker/compose.sso.yml up -d
```

Keycloak is then on http://localhost:8090. For SAML, generate a service provider key pair outside the repository:

```bash
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=kanop-sp" \
  -keyout ~/kanop-sp.key -out ~/kanop-sp.crt
```

Start the backend from the repository root with that file and these variables:

```bash
export SPRING_CONFIG_IMPORT=file:docker/keycloak/sso-test.yml
export KANOP_SAML_SP_KEY=file:$HOME/kanop-sp.key
export KANOP_SAML_SP_CERT=file:$HOME/kanop-sp.crt
export KANOP_SSO_AUTO_PROVISION=true # the test users get an account at their first login
java -jar backend/target/kanop-backend-0.17.0.jar
```

The Keycloak clients redirect to `http://localhost:8080`, so use that address.

### E-mail

Kanop sends password reset links, account activation links and notifications to the followers of a story. The
`mail` profile sends mail to `localhost:1025` without encryption or authentication, for Mailpit. Mailpit is in the
compose file under the `mail` profile. From the repository root, use the [manual setup](#manual-setup)
environment variables and stop any backend already listening on port 8080 before running these commands.

```bash
docker compose -f docker/compose.yml --profile mail up -d
(cd backend && mvn spring-boot:run -Dspring-boot.run.profiles=mail)
```

Read the messages at http://localhost:8025. A real relay is configured with the `spring.mail.*` properties: see
[Mail](https://kanop.hagnox.co/en/administration/mail/).

### MCP server

The endpoint is `/mcp` (stateless streamable HTTP). Every request needs a bearer token bound to one user, and the
tools call the same services as the REST API: a user can do nothing through MCP that the REST API would refuse.

Personal access tokens and the MCP server are off on a new instance. As administrator, turn them on in
**Settings → Instance → Access**, then create a token in **Settings → My account → Access tokens** with the `kanop.mcp` scope.
The token is shown once, and the page shows a client configuration to paste. Most clients accept this shape:

```json
{
  "mcpServers": {
    "kanop": {
      "type": "http",
      "url": "http://localhost:8080/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

Clients that support OAuth can use the public client `kanop-mcp` with the authorization code flow and PKCE;
discovery metadata is served under `/.well-known/`, and the client's callback goes in `KANOP_OAUTH_REDIRECT_URIS`.
The [MCP server](https://kanop.hagnox.co/en/api/mcp/) page of the docs lists every tool.

## Tests

- Backend, in `backend/`: `mvn test`. Cucumber features run on H2 in PostgreSQL mode (profile `test`). It needs
  `kanop-frontend` installed once by a root build.
- Frontend, in `frontend/`: `npm test` (watch) or `npm run test:ci` (single run with coverage).
- End to end, in `frontend/`: `npm run e2e` (`npm run e2e:ui` for the Playwright UI). It starts
  `backend/target/kanop-backend-*.jar` on port 8181 (`KANOP_E2E_PORT` to change it) with an in-memory database,
  so build the jar first. It waits 120 s for the server to start (`KANOP_E2E_SERVER_TIMEOUT`, in seconds). Install
  the browser once with `npx playwright install chromium`.
- `mvn install -Pe2e` in `backend/` installs Chromium and runs the Playwright suite after the backend build.

## Releases

The version is the one of the root `pom.xml`: Semantic Versioning, with 0.x versions until 1.0.0, never a
`-SNAPSHOT`.

`scripts/release-build.sh` builds a release from the repository root. It runs the full build with its tests
(`--skip-tests` skips them), then writes to `target/release/` the archives `kanop-<version>.tar.gz` and
`kanop-<version>.zip` (`bin/kanop`, `bin/kanop.cmd`, `lib/kanop.jar`, `config/kanop.env.example` and `README.md`
from `packaging/`, `LICENSE`, `THIRD-PARTY-NOTICES.md` and the CLI package `cli/kanop-cli-<version>.tgz`). It also builds the image `kanop:<version>`,
tagged `<major>.<minor>` and `<major>` as well (a pre-release such as `1.0.0-rc.1` only gets its own tag), with the
OCI labels `version`, `revision`, `created`, `source` and `licenses` (`AGPL-3.0-only`). `--image NAME` changes the image name. The
script needs bash, git, JDK 25, Maven, Node.js 24 or later and Docker.

`.github/workflows/release.yml` runs it when a tag `v<version>` is pushed on a commit of the default branch: tests,
image pushed for `linux/amd64` and `linux/arm64` to `ghcr.io/<owner>/kanop` (the repository variable `KANOP_IMAGE`
names another image), then a GitHub release with the files of `target/release/`. A new ghcr.io package stays
private until its visibility is changed in the package settings.

To prepare the next version:

1. Change the version in the three `pom.xml` files (root, `frontend`, `backend` parent) and in `cli/package.json`
   (`npm version <version> --no-git-tag-version` in `cli/`), in one commit.
2. Add its section to the upgrade notes of the site.
3. Tag that commit `v<version>` and push the tag.

After the first release, make the `kanop` package public in its GitHub settings and check that
`docker pull ghcr.io/<owner>/kanop:<version>` works without logging in.

## Layout

- `backend/`: Spring Boot application (`org.tbounsiar.kanop`), Flyway migrations, Cucumber tests
- `frontend/`: Angular and Taiga UI application, built by Maven and embedded in the backend jar
- `cli/`: the `kanop` command line client, a thin client of the MCP endpoint
- `site/`: product website and documentation (Astro Starlight), outside the Maven build
- `packaging/`: start scripts, settings template and README of the release archives
- `docker/`: `Dockerfile` and `Dockerfile.dockerignore` (application image), `compose.yml` (development
  PostgreSQL, Mailpit), `compose.example.yml` (the image on a server, with an existing or a bundled PostgreSQL),
  `compose.sso.yml` and `keycloak/` (test identity provider and its registrations `sso-test.yml`)
- `scripts/`: `start-dev.ts` (local development) and `release-build.sh` (release build)

## Licence

Kanop is free software under the GNU Affero General Public License v3.0 only (AGPL-3.0-only). It is free of
charge, with one edition: every feature is included and no licence file is needed. Outside contributions are
accepted under a contributor licence agreement, see [CONTRIBUTING.md](CONTRIBUTING.md) and
[Kanop is free software](https://kanop.hagnox.co/en/administration/editions/).
