---
title: Upgrade notes
description: Changes that need an action when you upgrade an existing installation.
---

Kanop follows [Semantic Versioning](https://semver.org/), with 0.x versions until 1.0.0: in 0.x, a new minor
version (0.9 to 0.10) can need an action. Each version below lists only the changes that may need one, newest
first. Read the sections of every version after the one you run, then upgrade as described in
[Operations](/en/administration/operations/#upgrade).

## 0.17.0

Kanop no longer reads a licence file: branding, the audit log, provisioning and every project app now work in
every instance, see [Kanop is free software](/en/administration/editions/). Remove `KANOP_LICENSE_FILE` from
your environment, and the licence file and its mount from your compose file or service. The user limit went with
the licence: administrators no longer see its banner or receive its mail, and the migration V87 drops the table
that recorded that mail.

An app stays a switch of each project, which its Product Owner or Scrum Master turns on. An app a project had
enabled without a licence that included it starts acting after the upgrade, and branding set in the folder
applies after the restart. The [audit log](/en/administration/audit-log/) records sign-ins, client addresses
included, in every instance: check its retention, 365 days by default. Team members added by a directory over
SCIM stay managed by it while a token with the `kanop.scim` scope is active; revoke that token to change them by
hand.

For API clients, `GET /api/v1/admin/license`, the MCP tool `get_license` and the command `kanop license get` are
removed. The apps of a project no longer have `feature` and `licensed`, and their `active` equals `enabled`. The
branding setup read by administrators (`GET /api/v1/admin/branding`) no longer has `licensed` and
`licenseStatus`. The error codes `APP_NOT_LICENSED` and `FEATURE_NOT_LICENSED` no longer occur; a disabled app
still answers `409 APP_DISABLED`.

A release now holds only two files on [GitHub](https://github.com/hagnox/kanop/releases):
`kanop-0.17.0.tar.gz` and `kanop-0.17.0.zip`. The jar, `compose.yml`, `compose.drawio.yml`,
`kanop.env.example`, the command line package and `SHA256SUMS` are no longer separate downloads, and the files
are no longer copied to another download site. The release page gives the SHA-256 of each archive.

The archive holds the [command line client](/en/api/cli/) in `cli/kanop-cli-0.17.0.tgz`. With Docker, keep your
`compose.yml` and change its image to `ghcr.io/hagnox/kanop:0.17.0`; the compose files to copy are in
[Docker Compose](/en/administration/existing-postgresql/#docker-compose) and
[draw.io](/en/administration/drawio/#self-hosted-editor).

The help links now open the documentation of the version you run: the default of `KANOP_DOCS_URL` is
`https://kanop.hagnox.co/{version}`, where `{version}` becomes the minor version of the server. If you set
`KANOP_DOCS_URL` to your own copy, nothing changes; add `{version}` only if that copy is split by version the same
way, see [Configuration](/en/administration/configuration/).

The user menu has a **Source code** link to the tag of the running version in the public repository, and the
archives hold the `LICENSE` file. If you run a modified Kanop, set `KANOP_SOURCE_CODE_URL` to the address of your
modified code, as the AGPL-3.0 requires.

## 0.16.0

The first start of 0.16.0 adds [portfolios](/en/user-guide/portfolios/) to the database: the migrations V85 and
V86 create the portfolio and portfolio member tables, link a project to at most one portfolio and let an
invitation target a portfolio. Existing data does not change. Back up the database before you upgrade, as for any
version.

Every user can create portfolios. Set `KANOP_PORTFOLIO_CREATION_ENABLED` to `false` to keep that to
administrators, see [Registration](/en/administration/configuration/#registration). Only a Product Owner of a
project can put it in a portfolio, and doing so gives the portfolio's members rights on it: a business owner acts
as its Product Owner and a portfolio stakeholder reads it, private projects included, until the project leaves the
portfolio.

The REST API has new routes under `/api/v1/portfolios` and `/api/v1/admin/portfolios`, and the MCP server 15 new
tools, such as `list_my_portfolios`, `get_portfolio_progress` and `set_portfolio_member`, see the
[REST API](/en/api/rest/#portfolios) and [MCP](/en/api/mcp/) pages. They refuse a personal access token limited
to some projects, since a portfolio spans several projects. An MCP client that keeps a list of tools sees them
after it reconnects, and the command line client within an hour, or at once with `--refresh`.

## 0.15.0

**Settings → Instance → Access** now has two switches: personal access tokens (REST API, command line) and the MCP
server. An instance upgraded from 0.14 starts with both on, as it worked before; a new installation starts with
both off. To keep one off whatever an administrator does on that page, set `KANOP_FORCE_PERSONAL_TOKENS_OFF` or
`KANOP_FORCE_MCP_OFF` to `true`, see [Access](/en/administration/access/) and
[Configuration](/en/administration/configuration/#programmatic-access).

The [assistant](/en/administration/assistant/) keeps the API key of its model provider encrypted with
`KANOP_ASSISTANT_ENCRYPTION_KEY` (`openssl rand -base64 32`), or with `KANOP_SCM_ENCRYPTION_KEY` when it is not
set. Without either, the provider key is refused. Set one before you configure the assistant, and keep it with
your other secrets: the database holds only the encrypted key.

Projects can be imported from a Kanop or iceScrum export, as files of up to `KANOP_IMPORT_MAX_SIZE` (512 MB by
default) sent to `/api/v1/project-imports`. A reverse proxy must accept a body a little larger on that path,
such as `client_max_body_size 520m` in a `location` of its own with nginx, see
[Behind a reverse proxy](/en/administration/deployment/#behind-a-reverse-proxy). Otherwise the proxy refuses
large files before Kanop can say why.

An uploaded file waits in `KANOP_IMPORT_FOLDER` (`kanop-imports` in the temporary folder by default) until the
import is confirmed. Kanop refuses to start when that folder is a symbolic link and, on Linux and macOS, when it
belongs to another account or other accounts may write into it without the sticky bit.

A project or a documentation space now holds at most 2000 pages, a page keeps its last 100 versions, and the
files one user attaches or imports, in every project and space together, must stay under 1 GB. The first save
of a page with more versions deletes the oldest ones. A user already above 1 GB can still read and delete files
but cannot add any. Change these limits with the `KANOP_LIMIT_*` properties, see
[Storage and search limits](/en/administration/configuration/#storage-and-search-limits). A global search stops
after 5 seconds and asks the user to narrow it.

Sprints are now numbered across the whole project instead of within each release: the first start of 0.15.0
renumbers them in the order of their releases, so a sprint shown as Sprint 2 may now be Sprint 7. Their order
does not change.

Tasks have no colour unless someone picks one. The same start clears every task and story template task whose
colour is the former yellow default `#ffcc01`, including a yellow picked on purpose, since the two cannot be
told apart.

`KANOP_PROJECT_CREATION_ENABLED` is new and `true` by default, so every user can still create projects; set it
to `false` to keep project creation to administrators, see
[Registration](/en/administration/configuration/#registration). The default of `KANOP_DOCS_URL`, where the
help links lead, is now `https://kanop.hagnox.co`; set it if you host the documentation yourself.

## 0.14.0

### Release files and image

The image is `ghcr.io/hagnox/kanop`. If you built `kanop:<version>` yourself with `scripts/release-build.sh`,
write `ghcr.io/hagnox/kanop:0.14.0` in your `docker run` command instead, or set `KANOP_IMAGE` for Compose.

Without Docker, start Kanop from the archive `kanop-0.14.0.tar.gz` with `bin/kanop`, which reads the same
environment file, see [Archive](/en/administration/deployment/#archive).

### SCIM server under `/scim/v2`

Kanop now answers on `/scim/v2` for [provisioning](/en/administration/provisioning/). If your reverse proxy
or firewall lets only some paths through, let `/scim/v2` through too, from the directory's addresses.
Otherwise there is nothing to do: the server refuses every request until a licence lists `provisioning` and an
administrator creates a `kanop.scim` token.

### Search in descriptions and page bodies

Search now also reads descriptions and page bodies. The first start of 0.14.0 adds to the `story`, `task`,
`feature` and `doc_page` tables a copy of their name and description (title and body for pages) without case
or accents, computed by the database.

PostgreSQL rewrites each of these tables while it adds the columns, and locks it meanwhile. On a large
instance, about 120,000 stories and 15,000 pages of 6 KB, plan a few minutes before the application answers.
The copies take about as much room as the texts. No extension and no new right is needed.

### Validation messages

Validation errors now state the limit in plain words: `at most 100 characters` instead of
`size must be between 0 and 100`, in the `fields` of a REST error and in MCP tool errors, which also name the
field as `name: ...`. A script or client that compared these texts must use the new ones. The error codes are
unchanged.

### Administration and password moved to Settings

The administration pages (Users, Branding, Licence, Audit log, Provisioning, Scripting) moved from the profile
to **Settings → Instance**, and the password to **Settings → Security**. The profile keeps the first name, last name,
email and photo. Nothing to do: the former addresses and bookmarks open the new pages, and the links in mails
point to them.

## 0.13.0

### Bitbucket Cloud connections

Projects can now connect Bitbucket Cloud repositories (see [Code](/en/user-guide/repositories/)).
`bitbucket.org` joins the default of `KANOP_SCM_ALLOWED_HOSTS`, and Kanop calls its API at
`api.bitbucket.org`. If you set `KANOP_SCM_ALLOWED_HOSTS` yourself, add `bitbucket.org` to it to use Bitbucket
Cloud.

### Script endpoints in `github` format remember deliveries for a year

A `github`-format script endpoint now refuses a body it already accepted for 365 days instead of 90 (see
[GitHub webhook signatures](/en/integrations/scripting/#github-webhook-signatures)). GitHub's signature has
no timestamp, so a captured delivery used to be accepted again after 90 days. Kanop keeps only a digest of each
signature, a few bytes per delivery. To keep the old retention, set `KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS=90`.

## 0.12.0

### Gitea and Forgejo: commit statuses read from the forge, issue import

Kanop now reads from Gitea and Forgejo the commit statuses of the commits linked in the last 24 hours, with a
growing delay per commit (see [CI status](/en/user-guide/repositories/#ci-status)). This is on by default and
makes new outbound calls from Kanop to these forges. The connection's token must be able to read commit
statuses, which the `write:repository` scope covers. To turn the reading off, set
`KANOP_SCM_CI_POLL_ENABLED=false`; Forgejo Actions runs and Gitea status events still arrive by webhook.

The issues of linked Gitea and Forgejo repositories can now be imported into the sandbox (see
[Import issues](/en/user-guide/repositories/#import-issues)). Kanop reads them with the connection's token,
which needs the `write:issue` scope, already the recommended one for comments. Add it to tokens created
without it.

## 0.11.0

### Content security policy under a sub-path

Under a sub-path (`KANOP_BASE_PATH` other than `/`), the content security policy now names the address of
`KANOP_PUBLIC_URL` instead of `'self'` (see [Under a sub-path](/en/administration/deployment/#under-a-sub-path)).
A browser that opens Kanop at another address, such as an internal host name or through a proxy that changes
the `Host` header, refuses its scripts and styles. Open Kanop at its `KANOP_PUBLIC_URL`, or correct
`KANOP_PUBLIC_URL`.

When the host of `KANOP_PUBLIC_URL` is an IP address, the policy keeps `'self'` and Kanop logs a warning at
startup. A trailing dot of the host name is dropped. At the root of a host nothing changes.

### Issue import from GitHub

Product Owners and Scrum Masters can now import the issues of a linked repository into the sandbox (see
[Import issues](/en/user-guide/repositories/#import-issues)). On GitHub, Kanop reads them with the
connection's fine-grained personal access token, which needs the repository permission Issues: Read. Without
it, the import answers that the forge refused the token. Add Issues: Read to the existing GitHub tokens.
GitLab tokens with the `api` scope need no change.

## 0.10.0

### Forge automation app

The automatic transitions from forge events are now the [forge automation app](/en/user-guide/apps/#forge-automation).
An instance whose licence does not list `forge-automation`, or that has no licence, stops applying them after
the upgrade. The rules are kept and apply again once a licence includes the app. In a licensed instance, the
upgrade enables the app in every project that had a rule on, so nothing changes there. Links, CI status and
release tags stay free.

Turning a rule on now needs the app to be active, through the web application, the REST API
(`PUT /api/v1/projects/{id}/scm/rules`), MCP (`update_scm_rules`) or the command line
(`kanop scm-rule update`). Without the licence feature the answer is `409 APP_NOT_LICENSED`, and with the app
disabled `409 APP_DISABLED`: enable it in the project's Apps first. Turning rules off and reading them always
work. The project (`GET /api/v1/projects/{id}`) and its events now carry `apps`, the enabled apps with their
`active` flag.

### Public address with a path

Kanop can now be served under a sub-path with `KANOP_BASE_PATH`, see
[Under a sub-path](/en/administration/deployment/#under-a-sub-path). After the upgrade, Kanop may refuse to
start, for the reason below.

Kanop refuses to start when the path of `KANOP_PUBLIC_URL` is not `KANOP_BASE_PATH` (`/` by default). A
`KANOP_PUBLIC_URL` such as `https://example.org/kanop` therefore stops the start until `KANOP_BASE_PATH=/kanop`
is set. Such an address never worked: the pages loaded their scripts and called the API outside the prefix.
Set `KANOP_BASE_PATH` to the path of the public address and forward the prefix without stripping it, or remove
the path from `KANOP_PUBLIC_URL`.

The same rule applies to `KANOP_ISSUER` when it is set: its path must be the base path, while its host may
differ. Give the issuer the base path, or leave `KANOP_ISSUER` unset so that it follows `KANOP_PUBLIC_URL`.

## 0.9.0

The first release. From a build of the sources made before it (version `0.0.1-SNAPSHOT`), read every section
of this version.

### Database migrated by a newer version

Kanop now refuses to start on a database that holds a migration it does not know, that is a database migrated
by a newer version. It stops before migrating anything and logs an `ERROR` that names the schema version and
the latest one it knows; it used to start with a warning only. To go back to an earlier version, restore the
backup taken before the upgrade, see [Roll back](/en/administration/operations/#roll-back). Upgrades with
pending migrations start as before.

### Licence user limit

Above the `maxUsers` of the licence, administrators now see a banner on every page and each receives one mail.
Nobody is blocked. To stop the notices, install
a licence for more users or disable the accounts no longer used.

The licence read (`GET /api/v1/admin/license`, MCP `get_license`, `kanop license get`) has `activeUsers` and
`userLimitExceeded` instead of `enabledUsers`. `activeUsers` leaves out the self-registered accounts still
waiting for their activation. A script that read `enabledUsers` reads `activeUsers`.

### Single sign-on registrations

Kanop no longer contains `application-sso.yml`, and the profile `sso` declares no provider. Declare your
providers in your own file and start Kanop with `SPRING_CONFIG_IMPORT=file:<path>`, see
[Single sign-on](/en/administration/sso/#declare-a-provider). A file named `application-sso.yml` that you
placed in the folder Kanop starts from or in its `config/` folder is still read with the profile `sso`.

An OIDC client id or secret holding a `${VARIABLE}` whose variable is not set now stops Kanop at startup, with
the variable named; it used to start and fail every sign-in. Set the variable, or remove the registration.

### Pending accounts

Self-registered accounts still waiting for their activation 30 days after their registration are now deleted,
with their links, once an hour. The first run after the upgrade deletes the ones already older. An account
with a place in a team or a project is kept. To keep the others, activate them first
(**Settings → Instance → Users**, **State** filter on **Pending**), or raise
`kanop.auth.email-verification.pending-account-ttl`.

Pending accounts are no longer found by the user search (`GET /api/v1/users`, MCP `search_users`), even by
their exact username, and adding one to a team or a project answers `404 USER_NOT_FOUND`. Activate the account,
or let the user follow the link. Administrators activate an account with `POST /api/v1/admin/users/{id}/activation`
or the MCP tool `activate_user`; the user list takes `state=PENDING` and each account carries
`registrationPending`.

### Email change verified through the new address

A user who changes their own email (`PUT /api/v1/me`) no longer gets it at once. The answer keeps `email` and
carries the new address in `pendingEmail`, which applies once the link mailed to it is followed. The current
address gets a notice of the request, then the usual notice once the change is done.

A script that changed a user's own email and then relied on the new one follows the mailed link
(`POST /api/v1/auth/email-change/confirm` with `{token}`), or has an administrator make the change:
`PUT /api/v1/admin/users/{id}` and the MCP tool `update_user` still apply it at once. Also new:
`POST /api/v1/me/email-change/resend`, `DELETE /api/v1/me/email-change`, and the field `pendingEmail` of
`GET /api/v1/me`, null when no change is pending.

### Email verification at registration

A self-registered account now stays inactive until the link mailed to its address is followed. Signing in
before that answers `BAD_CREDENTIALS`. Accounts that exist before the upgrade, and those created by
administrators, at the first start or by single sign-on, are active.

With `KANOP_REGISTRATION_ENABLED=true`, configure a [mail server](/en/administration/mail/), or create the
accounts as an administrator. A script that registered and then signed in follows the mailed link first, or
uses `POST /api/v1/admin/users`. `POST /api/v1/auth/register` takes an optional `language` (`en`, `fr`) for the
account and its activation mail; the new public endpoints are `POST /api/v1/auth/registration/confirm`
(`{token}`) and `POST /api/v1/auth/registration/resend` (`{email}`).

### Scripts

- Endpoint files read their secrets from `KANOP_ENDPOINT_SECRET_<NAME>`, and a file whose variable is not set is
  rejected. Rename each `KANOP_SCRIPT_SECRET_<NAME>` used by an endpoint `auth.secret` to
  `KANOP_ENDPOINT_SECRET_<NAME>`.
- A hook only gets the events of projects its `runAs` user can read. A hook whose `projectKeys` name a project
  it cannot read refuses the change (sync) or leaves a dead job `PROJECT_NOT_VISIBLE` (async). Give the
  `runAs` account a role in the projects the hook covers.
- A validation (sync) hook file that does not load refuses the changes it checks until it is fixed or removed.
  Fix the files the Files tab lists in error, or remove them.
- A mapping entry `{"user": {"email": ...}}` is ignored. Key the users by `username`, or by `issuer` and
  `subject`.
- A typed array or `ArrayBuffer` holds at most 1,048,576 elements or bytes. Raise
  `kanop.scripting.limits.max-typed-array-length` if a script needs more, see
  [Scripting extensions](/en/integrations/scripting/#enable-scripting).

### Outbound calls

Forge API calls and script calls are now held to the address Kanop checked, like single sign-on pictures.

- `KANOP_SCM_ALLOW_HTTP` is no longer read: plain http is allowed per host. Write the entry as `http://host` or
  `http://host:port` in `KANOP_SCM_ALLOWED_HOSTS` or `KANOP_SCM_INTERNAL_HOSTS`.
- A forge host must resolve to public addresses unless it is listed in the new `KANOP_SCM_INTERNAL_HOSTS`;
  calls to it are refused otherwise. Move a forge of your own network from `KANOP_SCM_ALLOWED_HOSTS` to
  `KANOP_SCM_INTERNAL_HOSTS`, see [Allowed hosts](/en/administration/forges/#allowed-hosts).
- In `kanop-scripting.json`, a host of `http.allowedHosts` must resolve to public addresses, or scripts get
  `HTTP_ADDRESS_NOT_ALLOWED`. Move the hosts of your own network to the new `http.internalHosts`.
- A script secret is sent only to the hosts it is bound to. The list form `"secrets": ["NAME"]` binds no host,
  so `kanop.http` refuses it with `SECRET_NOT_ALLOWED`. Write `"secrets": {"NAME": ["host"]}`, see
  [Scripting extensions](/en/integrations/scripting/).
- IPv6 addresses outside 2000::/3, SIIT addresses (`::ffff:0:a.b.c.d`) and the 6to4 relay 192.88.99.0/24 are
  refused for single sign-on pictures and every other outbound call. Nothing to do: no public host uses them.

### Branding from a folder

Branding is now set in a folder on the server, and applies only with a licence
that includes branding; without one, everyone sees Kanop's own look. The upgrade deletes the name, colour,
sign-in message, logos and favicon set in the web application.

Before upgrading, copy them into a folder: the settings from `GET /api/v1/branding` into `branding.json`, and
each file from the URL of `logoDark`, `logoLight` and `favicon` into `logo-dark.png` or `.svg`,
`logo-light.png` or `.svg`, and `favicon.png`. Then set `KANOP_BRANDING_DIR` (see
[Set up the folder](/en/administration/branding/#set-up-the-folder)) and install the licence file with
`KANOP_LICENSE_FILE`.

From then on, change the files in the folder and restart Kanop: writing to `/api/v1/admin/branding` and
`/api/v1/admin/branding/assets/{kind}` answers `405`, and the MCP tool `update_branding` and
`kanop branding update` are gone. `GET /api/v1/admin/branding` now describes the folder.

After the upgrade, open **Settings → Instance → Branding** to see which files were accepted:

- a WebP logo is refused: convert it to PNG or SVG;
- an SVG logo that is too costly to draw (many elements, `use` chains, heavy filters) or written in XML 1.1 is
  refused, and Kanop's own logo shows instead: simplify it or export it again as XML 1.0, see
  [Files](/en/administration/branding/#files);
- PNG logos are scaled down to 1024 px, and the favicon to 256 px;
- a product name or sign-in message holding invisible format characters (direction overrides, zero-width
  spaces, line or paragraph separators) is refused and the default text applies. Remove those characters from
  `branding.json` and restart Kanop. The zero-width joiner and non-joiner stay allowed.

### Sign-in attempts and registration

Failed passwords no longer lock the account: they make the sign-ins from that address wait, see
[Sign-in attempts](/en/administration/configuration/#sign-in-attempts). `423 ACCOUNT_LOCKED` is replaced by
`429 RATE_LIMITED` with `Retry-After`, so a client that handled the first handles the second. The settings under
`kanop.auth.lockout` keep their names; `duration` is now the longest wait.

`POST /api/v1/auth/register` answers `202 Accepted` without a body, also for an email address that already has
an account, whose owner is told by mail. A script that read the created account from the answer signs in and
reads `GET /api/v1/me`. A disabled account answers `BAD_CREDENTIALS` to a wrong password; `ACCOUNT_DISABLED`
comes only with the right one.

### Secure deployment defaults

Kanop now starts with safe settings and asks you to turn the open ones on. Check each line before you upgrade.

| Change | What to do |
| --- | --- |
| Self-registration is off by default | To keep it, set `KANOP_REGISTRATION_ENABLED=true` |
| Single sign-on no longer creates accounts by default. Identities already linked keep working; the first sign-in of an unknown identity is refused | Set `KANOP_SSO_AUTO_PROVISION=true` if your identity provider only knows people who should get an account, such as your organisation's directory |
| The session cookie is `Secure` and HSTS is sent, also without the profile `prod` | Nothing behind HTTPS or on `http://localhost`. For plain http on another host, during development only, set `KANOP_COOKIE_SECURE=false` (ignored with `prod`); the browser still needs HTTPS there because of the CSRF cookie |
| The CSRF cookie is `__Host-XSRF-TOKEN` (was `XSRF-TOKEN`), always `Secure`, and its token is accepted from the `X-XSRF-TOKEN` header only, never from a `_csrf` form parameter | Scripts that sign in like a browser read the new cookie name. Browsers reach Kanop over HTTPS or on `http://localhost`, `http://127.0.0.1` |
| Every response carries `Content-Security-Policy`, `Referrer-Policy: same-origin` and `Permissions-Policy` | Remove the same headers from your reverse proxy if it adds them, see [Security headers](/en/administration/deployment/#security-headers) |
| With `prod`, `KANOP_PUBLIC_URL` is required and must be `https://` (`http://` only for `localhost`, `127.0.0.1`, `[::1]`) | Set it to the address users open. The start fails before the database is migrated |
| With `prod`, forwarded headers are read from trusted proxies (`KANOP_FORWARD_HEADERS` defaults to `native`) | Nothing behind a proxy. Without a proxy, set `KANOP_FORWARD_HEADERS=none`, see [Behind a reverse proxy](/en/administration/deployment/#behind-a-reverse-proxy) |
| The Docker image always includes the profile `prod` | Give the image a `KANOP_PUBLIC_URL` and a keystore; `KANOP_JWT_ALLOW_GENERATED_KEY` is refused. Add your own profiles with `SPRING_PROFILES_ACTIVE` |
| The Docker image checks its health itself (`HEALTHCHECK`) | Remove a health check of your own that does the same, or keep it: yours wins |
