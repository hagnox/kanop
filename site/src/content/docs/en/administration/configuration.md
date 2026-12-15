---
title: Configuration
description: Environment variables read by Kanop and the prod profile.
---

Kanop reads its settings from the `application.yml` it ships with and from environment variables. Every
Spring Boot property can also be set as a variable, such as `KANOP_PUSH_ENABLED=false` for
`kanop.push.enabled`, or as an argument, such as `--kanop.push.enabled=false`. The tables below group the
variables by subject.

## Database and address

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_DB_PASSWORD` | Database password | required |
| `KANOP_DB_URL` | JDBC URL. Database, TLS and pool settings are in [Existing PostgreSQL](/en/administration/existing-postgresql/) | `jdbc:postgresql://localhost:5433/kanop` (the port of the development compose file) |
| `KANOP_DB_USER` | Database user | `kanop` |
| `SPRING_FLYWAY_USER`, `SPRING_FLYWAY_PASSWORD` | Separate account that runs the schema migrations, see [Separate migration and runtime accounts](/en/administration/existing-postgresql/#separate-migration-and-runtime-accounts) | empty (the database user) |
| `KANOP_PUBLIC_URL` | The address users and OAuth clients open, used in links, mails and token metadata. With `prod` it is required and must start with `https://`; `http://` is accepted only for `localhost`, `127.0.0.1` and `[::1]` | `http://localhost:8080` (none with `prod`) |
| `KANOP_BASE_PATH` | Path Kanop is served under, such as `/kanop`: every page, API, MCP and health address is below it. The path of `KANOP_PUBLIC_URL` must be the same, or Kanop refuses to start. Segments hold letters, digits, `-`, `.`, `_` and `~`. See [Under a sub-path](/en/administration/deployment/#under-a-sub-path) | `/` |
| `KANOP_FORWARD_HEADERS` | `native` reads the client address and scheme from the `X-Forwarded-*` headers of a trusted proxy, `none` ignores them. See [Behind a reverse proxy](/en/administration/deployment/#behind-a-reverse-proxy) | `none` (`native` with `prod`) |
| `SERVER_PORT` | HTTP port Kanop listens on | `8080` |
| `SERVER_ADDRESS` | Address Kanop listens on, such as `127.0.0.1` when the reverse proxy runs on the same host as the archive | every interface |
| `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES` | Proxies whose `X-Forwarded-*` headers Kanop trusts, as a CIDR list or a regular expression, see [Who can send the forwarded headers](/en/administration/deployment/#who-can-send-the-forwarded-headers) | private, loopback and link-local addresses |
| `KANOP_COOKIE_SECURE` | Marks the session cookie `Secure` and sends `Strict-Transport-Security`. Set `false` only for local development over plain http on another host than `localhost`; the CSRF cookie `__Host-XSRF-TOKEN` stays `Secure` anyway | `true` (always `true` with `prod`) |

## Start and memory

| Variable | Purpose | Default |
| --- | --- | --- |
| `JAVA_TOOL_OPTIONS` | JVM options, read by Java itself in the image and with the archive. The template sets the heap, `-Xmx1g` for a 2 GB container, see [Sizing](/en/administration/production-checklist/#sizing) | empty (Java's own heap size) |
| `SPRING_PROFILES_ACTIVE` | Profiles added to `prod`, which the image and the archive always include, see [Profiles](#profiles) | empty |
| `KANOP_ENV_FILE` | Environment file read by `bin/kanop` of the archive | `config/kanop.env` of the archive |
| `JAVA_HOME`, `JAVA_OPTS` | Java runtime and extra JVM options of `bin/kanop` | the `java` of the `PATH`, none |

The compose file of [Docker Compose](/en/administration/existing-postgresql/#docker-compose) reads five more
variables of its own, for the image, the files and the port it publishes.

## Accounts and sign-in

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_PASSWORD`, `KANOP_ADMIN_EMAIL` | First administrator, created only while no administrator exists. The password has 12 to 128 characters; without an email the account gets `<username>@localhost` | empty (none created) |
| `KANOP_REGISTRATION_ENABLED` | Lets visitors create an account from the login page, see [Registration](#registration) | `false` |
| `KANOP_PROJECT_CREATION_ENABLED` | Lets every user create projects; `false` keeps project creation to administrators, see [Registration](#registration) | `true` |
| `KANOP_PORTFOLIO_CREATION_ENABLED` | Lets every user create portfolios; `false` keeps portfolio creation to administrators | `true` |
| `KANOP_MAIL_FROM` | Sender address of the mails; the display name is the product name, see [Branding](/en/administration/branding/#emails) | `kanop@localhost` |
| `KANOP_SSO_AUTO_PROVISION` | Creates an account at the first single sign-on of an unknown identity | `false` |
| `KANOP_SSO_OIDC_PICTURE_CLAIM` | OIDC claim holding the user's picture address, used when the user has no photo, see [Single sign-on](/en/administration/sso/#profile-picture) | `picture` |
| `KANOP_SSO_SAML_PICTURE_ATTRIBUTE` | SAML attribute holding the user's picture address | empty (not read) |
| `SPRING_CONFIG_IMPORT` | A configuration file read in addition to the shipped one, such as `file:/etc/kanop/sso.yml` for the identity providers, see [Single sign-on](/en/administration/sso/#in-a-configuration-file) | empty |

## Tokens

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_JWT_KEYSTORE` | Keystore holding the token signing key (alias `kanop`) | empty |
| `KANOP_JWT_KEYSTORE_PASSWORD` | Keystore password | empty |
| `KANOP_JWT_ALLOW_GENERATED_KEY` | Generates a signing key in memory when no keystore is set. Refused with `prod` | `false` |
| `KANOP_ISSUER` | Issuer of the tokens Kanop signs and of its discovery documents, never taken from the request | empty (`KANOP_PUBLIC_URL`) |
| `KANOP_OAUTH_REDIRECT_URIS` | Redirect URIs of the `kanop-mcp` OAuth client, the callbacks of the MCP clients people connect | `http://127.0.0.1:6274/oauth/callback` |
| `KANOP_FORCE_PERSONAL_TOKENS_OFF` | `true` forces personal access tokens off, see [Programmatic access](#programmatic-access) | `false` |
| `KANOP_FORCE_MCP_OFF` | `true` forces the MCP server off, see [Programmatic access](#programmatic-access) | `false` |

OAuth access tokens last 15 minutes, and no refresh token is issued, see [Tokens](/en/administration/tokens/).

## Monitoring

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_MANAGEMENT_PORT` | Port of a second HTTP server that serves `/actuator/prometheus` without authentication, and health. Must differ from the server port. For the monitoring network only, never through the reverse proxy, see [Metrics](/en/administration/operations/#metrics) | empty (no metrics) |
| `KANOP_MANAGEMENT_ADDRESS` | Address the management server listens on | `127.0.0.1` (`0.0.0.0` in the Docker image) |

## Forges and assistant

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_SCM_ENCRYPTION_KEY` | Base64 of a 32-byte key that encrypts the forge secrets (`openssl rand -base64 32`), see [Forges](/en/administration/forges/#encryption-key). Without it, no forge connection can be saved; with another key, the stored secrets can no longer be read | empty |
| `KANOP_SCM_ALLOWED_HOSTS` | Forge hosts on the public internet that Kanop may call, comma-separated exact names. `host` allows any port, `host:port` only that port (`https://host` means port 443), `http://host[:port]` also allows plain http for that entry | `github.com,gitlab.com,bitbucket.org` |
| `KANOP_SCM_INTERNAL_HOSTS` | Forge hosts of your own network, written the same way. They may also resolve to loopback, private or IPv6 unique local addresses, see [Allowed hosts](/en/administration/forges/#allowed-hosts) | empty |
| `KANOP_SCM_DELIVERY_RETENTION_DAYS` | Days a processed forge delivery keeps its payload | `30` |
| `KANOP_SCM_DELIVERY_HASH_RETENTION_DAYS` | Days Kanop remembers a signed delivery body and refuses it again as a duplicate. GitHub, Gitea, Forgejo and Bitbucket Cloud signatures carry no time, so after this delay a captured body would be accepted again. Never shorter than the payload retention | `365` |
| `KANOP_SCM_CI_POLL_ENABLED` | Reads the commit statuses of recently linked commits from Gitea and Forgejo, since Forgejo sends no webhook for them, see [CI statuses from Gitea and Forgejo](/en/administration/forges/#ci-statuses-from-gitea-and-forgejo) | `true` |
| `KANOP_SCM_CI_POLL_WINDOW` | Age of the commits whose statuses are read | `24h` |
| `KANOP_SCM_CI_POLL_INTERVAL` | Time between two reading rounds | `1m` |
| `KANOP_SCM_CI_POLL_MAX_PER_RUN` | Commits read at most per round | `20` |
| `KANOP_SCM_CI_POLL_MAX_PER_CONNECTION` | Commits of one forge connection read at most per round | `5` |
| `KANOP_SCM_CI_POLL_MAX_PER_REPOSITORY` | Commits of one repository followed at most at once | `200` |
| `KANOP_SCM_CI_POLL_INITIAL_BACKOFF`, `KANOP_SCM_CI_POLL_MAX_BACKOFF` | Delay before a commit is read again, doubled at each read up to the maximum | `1m`, `1h` |
| `KANOP_SCM_ALLOW_HTTP` | No longer read: write `http://host` in one of the two host lists instead. A warning is logged while it is set | `false` |
| `KANOP_ASSISTANT_ENCRYPTION_KEY` | Base64 of a 32-byte key that encrypts the API key of the assistant's model provider (`openssl rand -base64 32`). Without any key, the provider API key is refused | `KANOP_SCM_ENCRYPTION_KEY` |
| `KANOP_ASSISTANT_HTTP_TIMEOUT` | Longest call to the assistant's model provider, from the host lookup to the end of the answer | `20s` |
| `KANOP_ASSISTANT_CHAT_TIMEOUT` | Longest step of an assistant conversation, where the model may take longer to answer | `120s` |

## Scripting

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_SCRIPTING_DIR` | Scripting configuration folder, see [Scripting extensions](/en/integrations/scripting/) | empty (scripting off) |
| `KANOP_SCRIPTING_RELOAD` | `manual` or `watch` | `manual` |
| `KANOP_SCRIPTING_HISTORY_DAYS` | Days of script run history kept | `30` |
| `KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS` | Days a `github`-format script endpoint refuses a body it already accepted, see [GitHub webhook signatures](/en/integrations/scripting/#github-webhook-signatures) | `365` |
| `KANOP_SCRIPT_SECRET_<NAME>` | Secret values used by scripts | none |
| `KANOP_ENDPOINT_SECRET_<NAME>` | Secret values checked by script endpoints | none |

These properties bound the script runs of one Kanop instance:

| Property | Purpose | Default |
| --- | --- | --- |
| `kanop.scripting.limits.max-concurrent-runs` | Scripts running at once: hooks, endpoints, schedules and mappings together | `8` |
| `kanop.scripting.limits.run-wait` | How long a run waits for a free slot before it is refused with 503 and `Retry-After: 5`. An async job waits for its turn instead | `1s` |
| `kanop.scripting.limits.max-typed-array-length` | Elements of one typed array, bytes of one `ArrayBuffer` | `1048576` |
| `kanop.scripting.limits.max-string-length` | Characters of one string | `16777216` |
| `kanop.scripting.workers` | Async hook jobs run at once | `4` |
| `kanop.scripting.jobs-per-project` | Async hook jobs of one project run at once, over every instance | `1` |

## Other settings

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_REPORTS_TIME_ZONE` | Time zone of the server's calendar, such as `Europe/Paris`: chart days of projects without a time zone of their own, audit log dates, assistant usage periods | empty (the server's zone, UTC in the Docker image) |
| `KANOP_IMPORT_MAX_SIZE` | Largest file a project import accepts, such as `512MB` or `2GB`. A reverse proxy in front of Kanop needs a body limit at least as large | `512MB` |
| `KANOP_IMPORT_FOLDER` | Folder where an uploaded import file waits, one hour at most, for the importer to confirm. It must not be a symbolic link. On Linux and macOS it must belong to the account that runs Kanop, which alone can read it, and other accounts must not be able to write into it unless it has the sticky bit, as `/tmp` does | empty (`kanop-imports` in the temporary folder) |
| `KANOP_BRANDING_DIR` | Folder holding `branding.json` and the logo and favicon files, read at startup, see [Branding](/en/administration/branding/) | empty (Kanop's own look) |
| `KANOP_DOCS_URL` | Base address of the product documentation, the folder that holds `en/` and `fr/`, linked from **Project settings → Apps**. `{version}` in it becomes the minor version of the server, such as `0.17`, so the links open the documentation of the version you run. Only `http` and `https` addresses are used. Point it to your own copy when users cannot reach the public site; empty removes the links | `https://kanop.hagnox.co/{version}` |
| `KANOP_DOCS_DRAWIO_URL` | Origin of the draw.io editor of project pages, see [draw.io diagrams](/en/administration/drawio/) | empty (draw.io off) |
| `KANOP_SOURCE_CODE_URL` | Address of the source code of the running version, opened by **Source code** in the user menu. The AGPL-3.0 (section 13) requires offering it to every user of the instance: if you run a modified Kanop, point it to your modified code. `{version}` in it becomes the release tag of the server, such as `v0.17.0`, or `main` for a build that is not a release. Empty or not `http`/`https` falls back to the default | `https://github.com/hagnox/kanop/tree/{version}` |

## Live updates

Browsers receive the changes made by other users through `GET /api/v1/events`, see
[Live updates](/en/user-guide/live-updates/). The `kanop.push.*` properties tune it:

| Property | Purpose | Default |
| --- | --- | --- |
| `kanop.push.enabled` | Live updates on or off. Off, the endpoint answers 204 and screens update when they load | `true` |
| `kanop.push.heartbeat` | Interval of the keep-alive comment; also how often the streams of ended sessions and revoked tokens are closed | `25s` |
| `kanop.push.timeout` | Lifetime of a stream; the browser then reconnects | `30m` |
| `kanop.push.retry` | Reconnection delay sent to clients | `3s` |
| `kanop.push.replay-size`, `replay-max-bytes`, `replay-age` | Events kept for a reconnection; beyond them a client gets `reset` | `2000`, `8MB`, `10m` |
| `kanop.push.max-streams-per-user` | Streams per user; a new one closes the oldest | `10` |
| `kanop.push.max-opens-per-user`, `opens-period` | Streams a user may open per period, refilled continuously; beyond, 429 | `20`, `1m` |
| `kanop.push.max-streams` | Streams per server; beyond, 503 | `1000` |
| `kanop.push.max-watched` | Public projects a stream may watch | `20` |
| `kanop.push.membership-ttl` | How long a user's project access is cached for the streams | `5m` |
| `kanop.push.queue-capacity` | Changes waiting to be sent; when full, clients get `reset` | `10000` |
| `kanop.push.outbox-capacity`, `outbox-max-bytes` | Messages and bytes waiting for one client. A slower client is disconnected and reconnects; a longer replay is a `reset` | `1000`, `1MB` |

Events are kept in memory, so live updates work within one Kanop instance. A reverse proxy must not buffer
`/api/v1/events` and must keep an idle response open longer than the heartbeat. The stream carries
`X-Accel-Buffering: no` for nginx; [Behind a reverse proxy](/en/administration/deployment/#behind-a-reverse-proxy)
has tested nginx and Traefik settings.

## Image uploads

Photos, single sign-on pictures and branding images are decoded and encoded again before Kanop stores them,
or serves them for the branding folder. Their size is checked on the file header first, then each decode
waits for one of a fixed number of slots.

| Property | Purpose | Default |
| --- | --- | --- |
| `kanop.images.max-concurrent-decodes` | Images the server decodes at once | `2` |
| `kanop.images.decode-wait` | How long an upload waits for a free slot before it is refused with 503 and `Retry-After: 5`. A single sign-on picture is then fetched again at the next sign-in | `2s` |

## Storage and search limits

By default any user can create a project, so these limits keep one member from filling the database or holding
the server busy. Existing content above a lowered limit stays; the limit applies to the next page, save or file.

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_LIMIT_DOC_PAGES` | Pages a project or a documentation space may hold. Past it a new page is refused; the existing pages can still be edited, moved and deleted | `2000` |
| `KANOP_LIMIT_DOC_VERSIONS` | Versions kept in the history of each page. A save past it deletes the oldest versions | `100` |
| `KANOP_LIMIT_ATTACHMENTS_PER_USER` | Size of the files one user may attach, in every project and space together, such as `1GB` or `500MB`. It comes on top of the limit of each project, 500 MB for its documentation and work item attachments | `1GB` |
| `KANOP_LIMIT_SEARCH_TIMEOUT` | Longest run of a global search, such as `5s`, rounded up to the second, `1s` at least. A longer search is stopped and the user is asked to narrow it | `5s` |

## Profiles

- `prod` refuses to start without `KANOP_PUBLIC_URL`, with a plain http one (loopback addresses excepted), or
  without `KANOP_JWT_KEYSTORE` and `KANOP_JWT_KEYSTORE_PASSWORD`. Cookies are always `Secure`, and forwarded
  headers are read from trusted proxies. The Docker image and the archive always include it, see
  [Deployment](/en/administration/deployment/).
- `mail` sends mail to a local Mailpit, for development. See [Mail](/en/administration/mail/).

The image and the archive include `prod` through `SPRING_PROFILES_INCLUDE=prod`; add another profile with
`SPRING_PROFILES_ACTIVE=mail`, and keep `prod` if you ever set `SPRING_PROFILES_INCLUDE` yourself. Identity
providers need no profile: they come from your own configuration file, see
[Single sign-on](/en/administration/sso/#declare-a-provider).

## Registration

Self-registration is off by default. Accounts then come from the first administrator, from administrators
(**Settings → Instance → Users**) and, with `KANOP_SSO_AUTO_PROVISION=true`, from the first single sign-on.
`KANOP_REGISTRATION_ENABLED=true` lets anyone who reaches the login page create an account.

A self-registered account stays inactive until its owner follows the link mailed to the address, so
registration needs a [mail server](/en/administration/mail/). Until then, signing in fails as with a wrong
password. **Activation e-mail not received?** on the login page mails a new link. A password reset link also
activates the account, so whoever owns the address can take over an account someone else registered with it.
Accounts created by an administrator, at the first start or by single sign-on are active at once.

`KANOP_PROJECT_CREATION_ENABLED=false` keeps project creation to administrators: new, imported and sample
projects. Other users get 403 `PROJECT_CREATION_DISABLED` and work in the projects they are invited to.
`KANOP_PORTFOLIO_CREATION_ENABLED=false` does the same for portfolios: other users get 403
`PORTFOLIO_CREATION_DISABLED` and see the portfolios they are members of.

Without a mail server, registration stays open but sends nothing. The registration page tells the visitor
that an administrator activates new accounts, and the account waits in the pending list of
[Users](/en/administration/users/#pending-accounts) until an administrator activates it.

A pending account is not found by the user search. Once it has waited longer than `pending-account-ttl` since
its registration, it is deleted at the next hourly run, unless it was given a place in a team or a project.

Registration does not tell whether an email address already has an account: both answers look the same, also
when two registrations race for one address. A taken address creates nothing, and its owner receives a mail
with the username and the password reset page. A taken username is still refused, since usernames are shown
to other members.

| Property | Purpose | Default |
| --- | --- | --- |
| `kanop.auth.email-verification.ttl` | How long an activation link works | `24h` |
| `kanop.auth.email-verification.max-requests-per-hour` | Activation links per account and hour, the registration mail included; further requests are ignored | `3` |
| `kanop.auth.email-verification.pending-account-ttl` | How long a self-registered account may wait for its activation before it is deleted | `30d` |

## Programmatic access

Two instance switches decide what may reach Kanop besides the web application. The web application's own
session is never affected.

- Personal access tokens cover the REST API with a token (the command line, scripts) and MCP clients that use a
  personal token. Off, the REST API refuses every bearer token, OAuth ones included, and MCP refuses personal
  tokens. The tokens are kept and work again once the switch is back on. MCP clients signed in through OAuth
  keep working, and provisioning tokens (`kanop.scim`, see [Provisioning](/en/administration/provisioning/))
  are never stopped.
- The MCP server covers every MCP client, with a personal token or OAuth. Off, `/mcp`, its discovery document
  and the OAuth sign-in of MCP clients answer 404. The REST API is not affected.

A new installation starts with both switches off. An instance upgraded from a version without them keeps them
on, as it worked before. An administrator changes them on the [Access](/en/administration/access/) page, which
also shows how many active personal tokens each switch stops. Through MCP an administrator can only turn a
switch off; a token never turns one on. Every change goes to the [audit log](/en/administration/audit-log/)
with its source: the web application, MCP or the configuration.

`KANOP_FORCE_PERSONAL_TOKENS_OFF=true` and `KANOP_FORCE_MCP_OFF=true` force a switch off whatever the
administrator chose, and lock it. When the variable is removed, the switch goes back to the administrator's
last choice.

## Sign-in attempts

Failed password checks, at sign-in or when a signed-in user types the current password, are counted per
account and client address. Beyond a limit, the checks from that address must wait (`429` with
`Retry-After`), and the password is not checked meanwhile. The account itself is never locked: access tokens,
MCP clients and single sign-on keep working, and a sign-in from another address is not affected.

| Property | Purpose | Default |
| --- | --- | --- |
| `kanop.auth.lockout.max-attempts` | Failures per account and address | `5` |
| `kanop.auth.lockout.source-max-attempts` | Failures per address, all accounts together | `20` |
| `kanop.auth.lockout.account-max-attempts` | Failures per account, from addresses it never signed in from | `50` |
| `kanop.auth.lockout.known-source-ttl` | How long an address the account signed in from is exempt from the last two limits | `30d` |
| `kanop.auth.lockout.initial-delay` | First wait; it doubles at each further failure, with one check allowed between two waits | `1m` |
| `kanop.auth.lockout.duration` | Longest wait | `15m` |
| `kanop.auth.lockout.reset-after` | Failures are forgotten after this time without one | `1h` |

With the defaults, one address gets 5 guesses on an account, then one more after 1, 2, 4 and 8 minutes, then
one every 15 minutes: about 100 a day. The address limit stops one address from trying many accounts. The
account limit stops many addresses from trying one account, without keeping its owner out of the addresses
they use. An IPv6 client counts as its /64 network.

A new password, a reset or an administrator setting the password clears the failures of the account. The
counters live in memory: a restart clears them, and with several instances each counts on its own. Behind a
reverse proxy, keep `KANOP_FORWARD_HEADERS=native` (the default with `prod`), or every client shares the
proxy's address.

Answers never tell whether an account exists: an unknown user, a disabled account and a wrong password get the
same error. Only the right password of a disabled account says that the account is disabled.
