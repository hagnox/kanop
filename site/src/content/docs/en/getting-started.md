---
title: Getting started
description: Install Kanop with Docker Compose or from the Java archive, sign in as administrator and explore the Peetic sample project.
---

Kanop runs on your own server, from a Docker image or from a Java archive. The steps below get an instance
running on your machine; you then sign in as administrator and open Peetic, a sample project with a sprint in
progress.

## Before you start

Kanop is a Java application that stores its data in PostgreSQL. It creates the database schema on first start
and updates it with each new version.

Choose one installation method. For a local trial on Linux, follow [With Docker Compose](#with-docker-compose),
then [check that Kanop is running](#check-that-kanop-is-running).

| | Docker Compose | Java archive |
| --- | --- | --- |
| You need | Docker with Compose | Java 25 (a JRE is enough) and PostgreSQL 16, 17 or 18 |
| Database for a try-out | A PostgreSQL container started by the same compose file | A PostgreSQL container you start yourself |
| Suits | Servers that already run Docker | Servers without Docker; the zip runs on Windows |

Both methods enable the `prod` profile. Kanop uses the key in the keystore to sign tokens and the public
address to build links. Use `http://localhost:8080` for a local trial. Outside the loopback interface,
the profile requires HTTPS. Set up a
[reverse proxy](/en/administration/deployment/#behind-a-reverse-proxy).

## Release files

Every version is published as a [GitHub release](https://github.com/hagnox/kanop/releases) with two archives for
Java 25:

| File | Use |
| --- | --- |
| `kanop-0.17.0.tar.gz` | Linux and macOS: start script, application, settings template, [command line client](/en/api/cli/) |
| `kanop-0.17.0.zip` | The same for Windows |

The Docker image of the version is `ghcr.io/hagnox/kanop:0.17.0`, which Docker pulls for you. Its compose file is
on the [Docker Compose](/en/administration/existing-postgresql/#docker-compose) page, ready to copy.

The commands on this page use version 0.17.0. The release page lists the SHA-256 of each archive: compare it with
the checksum of your download before you run anything. Use `sha256sum kanop-0.17.0.tar.gz` on Linux,
`shasum -a 256 kanop-0.17.0.tar.gz` on macOS or `(Get-FileHash kanop-0.17.0.zip).Hash` in PowerShell.

## With Docker Compose

Work in an empty folder. Save the compose file from
[Docker Compose](/en/administration/existing-postgresql/#docker-compose) in it as `compose.yml`. For a try-out,
its `bundled-db` profile adds a PostgreSQL container; the same page explains how to use your own server instead.

1. Create the keystore with the `keytool` shipped in the image. It asks for a keystore password. The image runs
   as uid 10001, so give that user read access to the file:

   ```bash
   docker run --rm -it -v "$PWD:/out" --user "$(id -u)" --entrypoint keytool ghcr.io/hagnox/kanop:0.17.0 \
     -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 \
     -keystore /out/kanop.p12 -validity 3650 -dname CN=kanop
   sudo chown 10001 kanop.p12 && sudo chmod 400 kanop.p12
   ```

2. Create `kanop.env` and restrict access with `chmod 600 kanop.env`. Set `KANOP_JWT_KEYSTORE_PASSWORD`
   to the password from step 1. Choose separate passwords for the database and the administrator
   (12 to 128 characters for the administrator). Replace `admin@example.org` with your email address.
   Avoid `$` in values because Compose interprets it as the start of a variable.

   ```properties
   KANOP_PUBLIC_URL=http://localhost:8080
   KANOP_DB_URL=jdbc:postgresql://postgres:5432/kanop
   KANOP_DB_PASSWORD=a-database-password
   KANOP_JWT_KEYSTORE_PASSWORD=the-keystore-password
   KANOP_ADMIN_USERNAME=admin
   KANOP_ADMIN_EMAIL=admin@example.org
   KANOP_ADMIN_PASSWORD=a-password-of-12-chars-or-more
   ```

3. Start Kanop and its database, then follow the log. `KANOP_ENV_FILE` and `KANOP_KEYSTORE_FILE` point Compose at
   the files in this folder instead of `/etc/kanop`; export them, because every later `docker compose` command
   run from this shell needs them too. `--env-file` passes the database password to Compose:

   ```bash
   export KANOP_ENV_FILE=./kanop.env KANOP_KEYSTORE_FILE=./kanop.p12
   docker compose --env-file kanop.env --profile bundled-db up -d
   docker compose logs -f kanop
   ```

:::caution
The bundled database stores data in the `kanop-server_postgres` volume without backups or TLS.
Before going into production, [move the data to a PostgreSQL server you back up](/en/administration/existing-postgresql/#move-to-your-own-server).
:::

## With Java, from the archive

Use Java 25 with `keytool` and an account that can create tables in a
[PostgreSQL 16, 17 or 18 database](/en/administration/existing-postgresql/).

If you already have a database, go to step 1. For a trial with Docker, start PostgreSQL from Bash.
Replace `a-database-password` with the password you will use in step 3.

```bash
docker run -d --name kanop-postgres -e POSTGRES_DB=kanop -e POSTGRES_USER=kanop \
  -e POSTGRES_PASSWORD=a-database-password -p 127.0.0.1:5432:5432 -v kanop-postgres:/var/lib/postgresql \
  postgres:18
```

1. Download the archive for your system from the [0.17.0 release](https://github.com/hagnox/kanop/releases/tag/v0.17.0).
   Check its SHA-256 as described in [Release files](#release-files). If the checksums match,
   unpack the archive and open the extracted folder.

   On Linux or macOS, run this from your downloads folder.

   ```bash
   tar -xzf kanop-0.17.0.tar.gz && cd kanop-0.17.0
   ```

   On Windows, run these commands in PowerShell from your downloads folder.

   ```powershell
   Expand-Archive .\kanop-0.17.0.zip -DestinationPath .
   Set-Location .\kanop-0.17.0
   ```

   The folder contains `bin/kanop` (`bin\kanop.cmd` on Windows), `lib/kanop.jar`, `config/kanop.env.example` and
   the command line client in `cli/`.

2. Create the keystore. `keytool` comes with Java and asks for a keystore password:

   ```bash
   keytool -genkeypair -alias kanop -keyalg RSA -keysize 2048 -storetype PKCS12 -keystore config/kanop.p12 -validity 3650 -dname CN=kanop
   ```

3. Copy `config/kanop.env.example` to `config/kanop.env`. Restrict read access to the account running Kanop.
   Set the database URL and password. Change `KANOP_DB_USER` if your PostgreSQL account differs from `kanop`.
   Use the absolute keystore path (for example `file:/C:/kanop-0.17.0/config/kanop.p12` on Windows)
   and the password from step 2. Enter your email address and choose an administrator password of 12 to
   128 characters.

   ```properties
   KANOP_PUBLIC_URL=http://localhost:8080
   KANOP_DB_URL=jdbc:postgresql://localhost:5432/kanop
   KANOP_DB_PASSWORD=a-database-password
   KANOP_JWT_KEYSTORE=file:/home/me/kanop-0.17.0/config/kanop.p12
   KANOP_JWT_KEYSTORE_PASSWORD=the-keystore-password
   KANOP_ADMIN_USERNAME=admin
   KANOP_ADMIN_EMAIL=admin@example.org
   KANOP_ADMIN_PASSWORD=a-password-of-12-chars-or-more
   ```

4. Run `bin/kanop` on Linux or macOS, or `.\bin\kanop.cmd` in PowerShell. Keep this terminal open while
   checking the installation. Press `Ctrl+C` to stop Kanop.

`bin/kanop` reads `config/kanop.env`, or the file named by `KANOP_ENV_FILE`. Each line is a `NAME=value` pair,
taken as is, as with `docker --env-file`. The script runs the `java` of `JAVA_HOME` when it is set, adds
`JAVA_OPTS` to the JVM options and passes its own arguments on to Kanop, for example
`bin/kanop --spring.mail.host=smtp.example.org`. To run Kanop as a service, see
[Deployment](/en/administration/deployment/#archive).

## Check that Kanop is running

Wait for `Started KanopApplication` in the log. With Docker Compose, press `Ctrl+C` to stop following
the log. The containers keep running. With the Java archive, open a second terminal.
Check for `"status":"UP"` at http://localhost:8080/actuator/health or in the output of this command.

```bash
curl http://localhost:8080/actuator/health
```

With Docker Compose, run `docker compose ps` in the same terminal. Look for `healthy` beside the
`kanop` container. If Kanop stops during startup, read the last log entries. Check the public URL,
the keystore path and password, and the connection to PostgreSQL.

## First sign-in

Open http://localhost:8080. Sign in with `KANOP_ADMIN_USERNAME` (`admin` in the examples) and the password
you set in `KANOP_ADMIN_PASSWORD`. Kanop creates this account only if the instance has no administrator.
After signing in, remove `KANOP_ADMIN_PASSWORD` from the configuration file.

To invite your team, open the **Members** tab of a project.
[Invitations](/en/user-guide/projects-and-roles/#invitations) work even when self-registration is off.
To allow sign-ups from the sign-in page, set `KANOP_REGISTRATION_ENABLED=true` and restart Kanop.
Set up [mail](/en/administration/mail/) to send activation and password reset links. Without a mail server,
an administrator must activate new accounts.

:::note
Both [access switches](/en/administration/access/) start off on a new instance.
In **Settings → Instance → Access**, enable **Personal access tokens** for REST scripts and **MCP server**
for MCP clients. The command line client needs both.
:::

## Sample project

To explore Kanop before entering your own work, select **Create a sample project** on the **Projects** page while
you have no project yet, or in the **New project** dialog. Kanop creates Peetic and opens it.

Peetic is a dating site for pets with two releases, four features, two actors and stories in every state.
You are both Product Owner and Scrum Master. Open **Releases** to find the closed first sprint and the
active second sprint, then open **Task board** to see the work in sprint 2.

Kanop creates Peetic in your language, English or French. Each copy gets its own name and key,
such as Peetic alice 2 and `PETALICE2`.

Scripts can create it too, with `POST /api/v1/projects/sample` or the MCP tool `create_sample_project`. When the
administrator keeps project creation to administrators (`KANOP_PROJECT_CREATION_ENABLED=false`), other users cannot
create it.

## Next steps

- Start with the [backlog](/en/user-guide/backlog/) of Peetic, then plan a sprint from the
  [Releases](/en/user-guide/planning/) tab.
- When you are ready for real work, [create your own project](/en/user-guide/projects-and-roles/#create-a-project).
- Go through the [production checklist](/en/administration/production-checklist/) before you invite the first
  users.
- [Configuration](/en/administration/configuration/) lists every variable, and
  [Deployment](/en/administration/deployment/) covers the Docker image, the archive as a service and the reverse
  proxy.
- To work from a terminal, install the [command line client](/en/api/cli/).
