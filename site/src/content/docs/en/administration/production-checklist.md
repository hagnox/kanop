---
title: Production checklist
description: What to set, keep secret, size, open in the firewall and check before people use a Kanop instance.
---

## Minimum configuration

- [ ] A PostgreSQL 16, 17 or 18 database and an account that can create tables in one schema, see
  [Existing PostgreSQL](/en/administration/existing-postgresql/). When the database is on another host, set
  `sslmode=verify-full` in `KANOP_DB_URL`: the driver's default falls back to plain text, see
  [TLS](/en/administration/existing-postgresql/#tls).
- [ ] A pinned release: the Docker image `ghcr.io/hagnox/kanop:0.17.0`, or the archive with Java 25 checked against
  the SHA-256 of its release page. Both always run with the profile `prod`, see [Docker
  image](/en/administration/deployment/#docker-image) and [Versions](/en/administration/deployment/#versions).
- [ ] `KANOP_PUBLIC_URL`, the `https://` address users open, at the root of a host name of its own. Choose it
  once: every token carries it, and a later change invalidates every token issued before, see
  [Change the public URL](#change-the-public-url).
- [ ] A token signing keystore, see [below](#token-signing-keystore).
- [ ] A reverse proxy that terminates TLS, see [Behind a reverse
  proxy](/en/administration/deployment/#behind-a-reverse-proxy). Kanop trusts the `X-Forwarded-*` headers of
  private and loopback addresses only. A proxy elsewhere, or other hosts of those ranges that can reach Kanop, need
  `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES`, see [Who can send the forwarded
  headers](/en/administration/deployment/#who-can-send-the-forwarded-headers).
- [ ] The first administrator: `KANOP_ADMIN_USERNAME`, `KANOP_ADMIN_EMAIL` and a `KANOP_ADMIN_PASSWORD` of 12
  to 128 characters. Kanop creates the account only while no administrator exists. Without
  `KANOP_ADMIN_EMAIL` the account gets `<username>@localhost` and cannot receive a password reset. Remove the
  password from the environment once the account is there.
- [ ] Mail, for registration, password resets and notifications: `KANOP_MAIL_FROM` and the `spring.mail.*`
  properties of your relay, with STARTTLS required as in the file below. Port 465 is set differently, see
  [Your mail relay](/en/administration/mail/#your-mail-relay). Without it, no mail is sent.
- [ ] `KANOP_REPORTS_TIME_ZONE`, such as `Europe/Paris`: the days of the charts follow it. Without it they
  follow the server's zone, which is UTC in the Docker image.
- [ ] Single sign-on, if you use it, see [Single sign-on](/en/administration/sso/). Self-registration
  (`KANOP_REGISTRATION_ENABLED`) and account creation at the first single sign-on (`KANOP_SSO_AUTO_PROVISION`)
  stay off unless you turn them on, see [Registration](/en/administration/configuration/#registration).
- [ ] If people will connect MCP clients, the callback URL of each client in `KANOP_OAUTH_REDIRECT_URIS`. The
  default only accepts the MCP Inspector on `127.0.0.1`, see
  [OAuth client for MCP clients](/en/administration/tokens/#oauth-client-for-mcp-clients).
- [ ] If projects will connect a forge (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud),
  `KANOP_SCM_ENCRYPTION_KEY`, see [Configuration](/en/administration/configuration/).
- [ ] A daily backup of the database and of the files Kanop does not keep in it (keystore, keys,
  environment file), see [What to back up](/en/administration/operations/#what-to-back-up), and the probes in
  your monitoring, see [Health and probes](/en/administration/operations/#health-and-probes).

The environment file of a typical instance with the Docker image. Make it readable by root only, or, with the
archive, by the account that runs Kanop only. The `/run/kanop/` paths are inside the container: mount the
keystore there, see [Docker image](/en/administration/deployment/#docker-image), and the CA certificate of the
database, see [TLS](/en/administration/existing-postgresql/#tls).

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop?sslmode=verify-full&sslrootcert=/run/kanop/db-ca.crt
KANOP_DB_USER=kanop
KANOP_DB_PASSWORD=...
KANOP_PUBLIC_URL=https://kanop.example.org
KANOP_JWT_KEYSTORE=file:/run/kanop/kanop.p12
KANOP_JWT_KEYSTORE_PASSWORD=...
KANOP_ADMIN_USERNAME=admin
KANOP_ADMIN_EMAIL=admin@example.org
KANOP_ADMIN_PASSWORD=...
KANOP_MAIL_FROM=kanop@example.org
SPRING_MAIL_HOST=smtp.example.org
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=kanop@example.org
SPRING_MAIL_PASSWORD=...
SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_REQUIRED=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_SSL_CHECKSERVERIDENTITY=true
KANOP_REPORTS_TIME_ZONE=Europe/Paris
KANOP_SCM_ENCRYPTION_KEY=...
JAVA_TOOL_OPTIONS=-Xmx1g
```

Run the container with a memory limit of 2 GB (`--memory 2g`, or `mem_limit: 2g` in a compose file); the
Java heap takes 1 GB of it, see [Sizing](#sizing). Every other variable is in
[Configuration](/en/administration/configuration/).

## Secrets

| Secret | Needed | If it leaks |
| --- | --- | --- |
| `KANOP_DB_PASSWORD` | always | change the password of the database account, then the variable |
| `SPRING_FLYWAY_PASSWORD` | with a separate account for the migrations, see [Existing PostgreSQL](/en/administration/existing-postgresql/) | change the password of that account, then the variable |
| Keystore file and `KANOP_JWT_KEYSTORE_PASSWORD` | always with `prod` | anyone can sign tokens for any user: [replace the keystore](#rotate-the-keystore) at once |
| `KANOP_SCM_ENCRYPTION_KEY` | when a project connects a forge | together with a database dump, the forge tokens and webhook secrets can be read. Revoke them at the forge, generate a new key (`openssl rand -base64 32`), restart Kanop with it, then enter a new token and webhook secret on each forge connection |
| `KANOP_ASSISTANT_ENCRYPTION_KEY` | when the assistant's provider needs an API key, see [Assistant](/en/administration/assistant/) (the forge key serves when it is empty) | together with a database dump, the provider API key can be read. Revoke it at the provider, set a new key, restart Kanop, then enter a new API key on the Assistant page |
| OIDC client secrets | with OIDC, see [Single sign-on](/en/administration/sso/#in-a-configuration-file) | create a new secret at the provider, then set the variable (`SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_<ID>_CLIENTSECRET`, or the one a `${...}` placeholder of the single sign-on file names) |
| SAML key pair, the files named in the single sign-on file | with signed SAML requests, see [SAML service provider key](/en/administration/sso/#saml-service-provider-key) | create a new key pair, give the certificate to the provider and replace the files |
| `SPRING_MAIL_PASSWORD` | when the relay needs authentication | change it at the relay |
| `KANOP_SCRIPT_SECRET_<NAME>`, `KANOP_ENDPOINT_SECRET_<NAME>` | with [scripting](/en/integrations/scripting/) | replace the value at both ends |
| `KANOP_ADMIN_PASSWORD` | at the first start only | change the password of that account |

Keep the secrets in the environment file. The single sign-on file then holds only `${VARIABLE}` placeholders
and can be stored like any other setting. Kanop never logs these values. What the loss of each file or key
costs is in [What to back up](/en/administration/operations/#what-to-back-up); a lost database, mail or script
password costs nothing, since you set a new value at both ends.

## Token signing keystore

Every access token Kanop issues, personal or OAuth (command line, MCP clients, scripts), is signed with one
RSA key: the entry `kanop` of a PKCS#12 keystore. Generate it with the `keytool` command of
[Docker image](/en/administration/deployment/#docker-image), make it readable only by the account that runs
Kanop (uid 10001 in the image), and keep a copy with the backups, apart from the database dumps.

### Rotate the keystore

Kanop holds one key and no previous one, so a new key invalidates every token signed with the old one. Rotate the key
when it may have leaked, or when your policy asks for it:

1. Generate a new keystore under another file name, for example `/etc/kanop/kanop-2027.p12`, owned by uid
   10001 and readable by it only (`chown 10001 ...`, `chmod 400 ...`).
2. With the Docker image, mount the new file at the same place (`-v
   /etc/kanop/kanop-2027.p12:/run/kanop/kanop.p12:ro`, or `KANOP_KEYSTORE_FILE` with the release's compose file),
   set its `KANOP_JWT_KEYSTORE_PASSWORD`, and recreate the container (`docker compose up -d`): a restart keeps the
   old mount. With the archive, point `KANOP_JWT_KEYSTORE` and `KANOP_JWT_KEYSTORE_PASSWORD` at it and restart
   Kanop.
3. Tell users: browser users sign in again, personal access tokens are refused and must be created again
   (**Settings → My account → Access tokens**), and MCP clients authorize again. Update the tokens of CI jobs and scripts.

Once Kanop runs with the new keystore and a newly created token works, delete the old keystore and its
backups, so that no restore puts the old key back in service.

## Change the public URL

Every token names the public URL twice: as its issuer (`iss`) and in its audience (`<public URL>/mcp`,
`<public URL>/api`). `KANOP_ISSUER` only changes the issuer, and the audience always follows
`KANOP_PUBLIC_URL`, so keeping the old address in `KANOP_ISSUER` does not save the old tokens. Leave
`KANOP_ISSUER` unset.

After a change of `KANOP_PUBLIC_URL`:

1. Point the reverse proxy and its certificate at the new host name, and restart Kanop with the new value.
2. Register the new addresses at each single sign-on provider: the OIDC redirect URI, and the SAML entity id and
   reply address, see [Addresses to register at the
   provider](/en/administration/sso/#addresses-to-register-at-the-provider).
3. Change the webhook URL on each forge: **Webhook setup**, under each connection, shows the new one.
4. Give the callers of script endpoints their new address.
5. Tell users: personal access tokens are refused and must be created again (**Settings → My account → Access tokens**). MCP
   clients connect to the new address and authorize again; the command line signs in again with a new token (`kanop
   login --url <new URL> --token-stdin`). Links in mails sent before the change point to the old address.

`KANOP_OAUTH_REDIRECT_URIS` holds the callbacks of the MCP clients, not Kanop's own address: it does not change.

## Sizing

Kanop is one Java process and one PostgreSQL database. Profile pictures and every other upload are stored in
the database, so the server needs no data folder of its own.

| Resource | Start with | Why |
| --- | --- | --- |
| Memory of the Kanop container | a 2 GB limit (`--memory 2g`), with `JAVA_TOOL_OPTIONS=-Xmx1g` | up to about 450 MB were measured outside the Java heap: a 1 GB heap leaves room for it |
| CPU | 2 cores | the start, about a minute, uses them; at rest Kanop uses almost none |
| PostgreSQL | your usual small instance | an empty database is 8 MB |
| Disk for the backups | ten times the size of the daily dump | keep several days of dumps |

These figures come from a load test in November 2026, with PostgreSQL 18 and a Java heap limited to 512 MB:
two browser sessions worked without pause for eight minutes on boards, backlog, planning, comments, pictures
and live updates. The heap used after each collection stayed near 135 MB, the whole process used 820 to
950 MB, and the database grew by 3 MB. A shorter run made about 150 requests per second on average, 260 at the
peak, with up to 62 live update streams open. A team of a few dozen users makes far fewer requests than that.

Give Kanop more memory when the log shows `OutOfMemoryError` or the container is restarted for its memory
limit, and watch the CPU and memory of the container in your monitoring, see
[Metrics](/en/administration/operations/#metrics).

## One instance only

Run one Kanop instance per database. Kanop keeps state in memory that a second instance would not see:

- browser sessions: a user signed in on one instance is anonymous on the other;
- live updates: a change made through one instance reaches only the browsers connected to it;
- OAuth authorizations and consents: a token issued to an MCP client by one instance is refused by the other;
- sign-in attempt counters and the stream limits, which each instance would count on its own.

:::caution
Kanop does not detect a second instance and has no cluster mode. A second instance on the same database starts
without a warning; users are then signed out whenever a request reaches the other instance, and miss the changes
made through it.
:::

For availability, rely on a restart policy (`--restart unless-stopped`, or your orchestrator) and on the
backups. Kanop starts in about a minute; a
restart signs browser users out and makes MCP clients authorize again, while personal access tokens keep
working. During an upgrade, stop the old instance before the new one starts, see
[Upgrade](/en/administration/operations/#upgrade).

## Ports and firewall

Inbound:

| Port | From | For |
| --- | --- | --- |
| 443 (and 80 for the redirect) on the proxy | users, MCP clients, the command line; forges sending webhooks to `/api/v1/scm/webhooks/`; callers of script endpoints | everything |
| 8080 on Kanop (`SERVER_PORT`) | the reverse proxy only | the proxied traffic |
| `KANOP_MANAGEMENT_PORT` on Kanop, when set | Prometheus only, never the proxy. It listens on `KANOP_MANAGEMENT_ADDRESS`: `127.0.0.1` with the archive, `0.0.0.0` in the image, so publish it on `127.0.0.1` or a monitoring network | the [metrics](/en/administration/operations/#metrics) |

Outbound, from Kanop:

| To | Port | When |
| --- | --- | --- |
| PostgreSQL | 5432, or the port of `KANOP_DB_URL` | always |
| Your mail relay | 587, or 465 | when mail is set |
| The OIDC provider: the `issuer-uri` host and the token, key and userinfo hosts of its discovery document (`login.microsoftonline.com` and `graph.microsoft.com` for Entra ID) | 443 | with OIDC |
| The SAML provider (`metadata-uri` host) | 443 | with SAML and a metadata address |
| Hosts of profile pictures named by the provider | 443 | with a picture claim or attribute, see [Profile picture](/en/administration/sso/#profile-picture) |
| `api.github.com`, `gitlab.com`, `api.bitbucket.org`, your own forges (`KANOP_SCM_ALLOWED_HOSTS`, `KANOP_SCM_INTERNAL_HOSTS`) | 443, or the port of the forge | when a project connects a forge |
| The assistant's model provider (its base URL) | 443, or the port of the base URL | when the [assistant](/en/administration/assistant/) is set up |
| Hosts listed in the scripting file | 443, or the listed port | with [scripting](/en/integrations/scripting/) |

Nothing else: Kanop sends no usage data and checks for no update. The
browsers reach the identity provider themselves for its sign-in page.

## Before you open it

- [ ] Kanop starts: the log shows `Started KanopApplication`, then, on the first start,
  `Bootstrap administrator '<username>' created`. A line `Bootstrap admin skipped` says why the account was not
  created: a password outside 12 to 128 characters, or a username already taken by an account that is not an
  administrator. A refused setting is named in the log, see
  [What prod checks at startup](/en/administration/deployment/#what-prod-checks-at-startup).
- [ ] The checks of [Check the proxy](/en/administration/deployment/#check-the-proxy) pass.
- [ ] The administrator signs in, sends a password reset mail to themselves, and, with single sign-on, signs in
  through each provider.
- [ ] A backup was taken and read back with `pg_restore --list`, see
  [Back up](/en/administration/operations/#back-up).
- [ ] Before each upgrade, read the [upgrade notes](/en/administration/upgrade-notes/).
