# Kanop

This folder runs Kanop with Java 25 and a PostgreSQL 16, 17 or 18 database. The full documentation is at
https://kanop.hagnox.co/en/getting-started/.

```
bin/kanop                       start script (Linux, macOS)
bin/kanop.cmd                   start script (Windows)
lib/kanop.jar                   the application, web UI included
config/kanop.env.example        settings template
cli/kanop-cli-<version>.tgz     command line client
LICENSE                         GNU Affero General Public License v3.0, the licence of Kanop
THIRD-PARTY-NOTICES.md          licences of the bundled libraries
```

## Install

Run the commands from the unpacked folder. Prepare a [PostgreSQL database](https://kanop.hagnox.co/en/administration/existing-postgresql/)
and give the Kanop account permission to create tables in its schema. For a local trial, set
`KANOP_PUBLIC_URL=http://localhost:8080` in step 2.

1. Create the token signing keystore. `keytool` comes with Java and asks for a password:

   ```bash
   keytool -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 -keystore config/kanop.p12 -validity 3650 -dname CN=kanop
   ```

2. Copy `config/kanop.env.example` to `config/kanop.env`, make it readable by the account that runs Kanop only
   (it holds passwords), and fill it in: public address, database, keystore (`KANOP_JWT_KEYSTORE=file:` and the
   absolute path of `config/kanop.p12`) and its password, first administrator.

3. Start Kanop:

   ```bash
   bin/kanop
   ```

   On Windows: `bin\kanop.cmd`. Kanop logs to the terminal and is ready when the log shows
   `Started KanopApplication`; `curl http://localhost:8080/actuator/health` then reports `"status":"UP"`.
   Open the public address and sign in with the administrator of `config/kanop.env`. Kanop creates that account
   only while the instance has no administrator; once you have signed in, remove `KANOP_ADMIN_PASSWORD` from the
   file.

## Start script

`bin/kanop` reads `config/kanop.env`, or the file named by `KANOP_ENV_FILE`. Each line is a `NAME=value` pair
taken as is, as with `docker --env-file`: no quotes, no variable expansion, lines starting with `#` skipped. Its
values replace those of the environment, so the same file also works with `docker run --env-file`.

`JAVA_HOME` selects the Java runtime and `JAVA_OPTS` adds JVM options (the template already sets the heap with
`JAVA_TOOL_OPTIONS`). Arguments are passed on to Kanop, for example
`bin/kanop --spring.mail.host=smtp.example.org`.

Kanop runs with the `prod` profile: it needs an `https://` public address (`http://localhost` for a try-out on
one machine) and the keystore, and refuses to start without them. It listens on port 8080, behind a reverse
proxy that terminates TLS. Other profiles, such as `mail`, are added with `SPRING_PROFILES_ACTIVE`.

## Command line client

The client needs Node.js 24 or later and is not on the npm registry. Install it from this folder:

```bash
npm install -g ./cli/kanop-cli-<version>.tgz
```

It works once an administrator has turned on personal access tokens and the MCP server in
**Settings → Instance → Access**; both are off on a new installation. Follow the [CLI sign-in instructions](https://kanop.hagnox.co/en/api/cli/),
then run `kanop whoami` to check which account the client uses.

## More

- Every setting: https://kanop.hagnox.co/en/administration/configuration/
- Reverse proxy, running as a service, backups: https://kanop.hagnox.co/en/administration/deployment/ and
  https://kanop.hagnox.co/en/administration/operations/
- Upgrades: read the notes of every version since yours before replacing this folder with a newer one,
  https://kanop.hagnox.co/en/administration/upgrade-notes/
