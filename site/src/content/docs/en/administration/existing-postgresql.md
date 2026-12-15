---
title: Existing PostgreSQL
description: The database, account and rights Kanop needs on a PostgreSQL server you already run, with TLS and pool settings.
---

Kanop keeps everything in one PostgreSQL database. At each start, Flyway creates or migrates the tables with
the account Kanop connects with, so that account must be able to create tables in one schema. It needs no
superuser, no `CREATEDB` or `CREATEROLE`, no `TEMP` right and no extension.

Kanop is tested with PostgreSQL 18.7, 17.11 and 16.14. Older versions are not tested.

## Create the database and the account

Run one of the three set-ups below in `psql`, as a PostgreSQL superuser or as a role with `CREATEDB` and
`CREATEROLE`. `\password` asks for the password, so it stays out of your shell history. The set-ups differ only
in what the account owns around the tables it creates.

The account owns the database. This is the simplest:

```sql
create role kanop login;
\password kanop
create database kanop owner kanop;
```

The database stays yours and the account owns a schema named after it. PostgreSQL finds that schema through
`$user` in the default `search_path`, so the JDBC URL needs nothing more:

```sql
create role kanop login;
\password kanop
create database kanop;
revoke all on database kanop from public;
grant connect on database kanop to kanop;
\c kanop
create schema kanop authorization kanop;
```

The account owns nothing and only gets rights on the `public` schema:

```sql
create role kanop login;
\password kanop
create database kanop;
revoke all on database kanop from public;
grant connect on database kanop to kanop;
\c kanop
grant usage, create on schema public to kanop;
```

Since PostgreSQL 15, `public` no longer lets every role create tables. Without one of these set-ups, Kanop
stops at its first start with:

```text
Message    : ERROR: permission denied for schema public
```

Then point Kanop at the database in its environment file. The `sslmode` and `sslrootcert` parameters turn on
TLS with a certificate check; the CA file must exist at that path, see [TLS](#tls):

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop?sslmode=verify-full&sslrootcert=/run/kanop/db-ca.crt
KANOP_DB_USER=kanop
KANOP_DB_PASSWORD=...
```

At its first start Kanop creates the tables: the log shows `Successfully applied`, the number of migrations and
the schema, then `Started KanopApplication`.

### Separate migration and runtime accounts

To keep the running application from changing the schema, give Flyway an account of its own. Here
`kanop_owner` owns the schema and runs the migrations, and `kanop_app` only reads and writes rows:

```sql
create role kanop_owner login;
\password kanop_owner
create role kanop_app login;
\password kanop_app
create database kanop;
revoke all on database kanop from public;
grant connect on database kanop to kanop_owner, kanop_app;
\c kanop
create schema kanop authorization kanop_owner;
grant usage on schema kanop to kanop_app;
alter default privileges for role kanop_owner in schema kanop
  grant select, insert, update, delete on tables to kanop_app;
alter default privileges for role kanop_owner in schema kanop
  grant usage, select on sequences to kanop_app;
```

The default privileges cover the tables Flyway creates later, at each upgrade, so set them before the first
start. On a database that is already migrated, also run `grant select, insert, update, delete on all tables in
schema kanop to kanop_app` and `grant usage, select on all sequences in schema kanop to kanop_app`.

The schema is not named after the runtime account, so the URL names it. Flyway uses the same URL with the
account of `SPRING_FLYWAY_USER` and `SPRING_FLYWAY_PASSWORD`:

```properties
KANOP_DB_URL=jdbc:postgresql://db.example.org:5432/kanop?currentSchema=kanop&sslmode=verify-full&sslrootcert=/run/kanop/db-ca.crt
KANOP_DB_USER=kanop_app
KANOP_DB_PASSWORD=...
SPRING_FLYWAY_USER=kanop_owner
SPRING_FLYWAY_PASSWORD=...
```

Flyway closes its connection once the migrations are done; the connection pool only uses `kanop_app`.

## TLS

The driver is pgJDBC, and `sslmode` in the URL decides how it uses TLS. Its default falls back to plain text
without a warning, so set it:

| `sslmode` | Behaviour |
| --- | --- |
| not set (`prefer`) | TLS when the server offers it, plain text otherwise |
| `require` | TLS or no connection, but the server certificate is not checked |
| `verify-full` | TLS, and the certificate must be signed by the CA of `sslrootcert` and name the host of the URL |

With `verify-full`, give the CA certificate of the database server as a file. In Docker, mount it, for example
with `-v /etc/kanop/db-ca.crt:/run/kanop/db-ca.crt:ro`, and set `sslrootcert=/run/kanop/db-ca.crt`. With the
[compose file](#docker-compose), add `- /etc/kanop/db-ca.crt:/run/kanop/db-ca.crt:ro` under the `volumes` of
the `kanop` service. With the archive, `sslrootcert` gives the path on the host, such as
`/etc/kanop/db-ca.crt`. A certificate signed by another CA stops Kanop at startup with `SSL error:
(certificate_unknown) PKIX path building failed`.

## Connection pool

Kanop uses HikariCP with the Spring Boot defaults. Since the minimum number of idle connections equals the
maximum, it opens all its connections at startup.

| Setting | Variable | Default |
| --- | --- | --- |
| Maximum pool size | `SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE` | `10` |
| Minimum idle connections | `SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE` | same as the maximum |
| Wait for a free connection | `SPRING_DATASOURCE_HIKARI_CONNECTION_TIMEOUT` | `30000` ms |
| Close an idle connection above the minimum | `SPRING_DATASOURCE_HIKARI_IDLE_TIMEOUT` | `600000` ms (10 min) |
| Replace a connection | `SPRING_DATASOURCE_HIKARI_MAX_LIFETIME` | `1800000` ms (30 min) |
| Keep an idle connection alive | `SPRING_DATASOURCE_HIKARI_KEEPALIVE_TIME` | `120000` ms (2 min) |

When a firewall or a pooler between Kanop and PostgreSQL closes idle connections, keep `MAX_LIFETIME` a few
minutes below its limit. The pool must fit in the server's `max_connections` (100 by default) next to its
other clients. With separate accounts, Flyway opens one more connection during startup, and a limit set with
`alter role ... connection limit` counts these connections too.

## Docker Compose

This compose file runs the image of the [release](/en/getting-started/#release-files) against your
PostgreSQL. Save it as `compose.yml` in a folder of its own:

```yaml
name: kanop-server

services:
  kanop:
    image: ${KANOP_IMAGE:-ghcr.io/hagnox/kanop:0.17.0}
    restart: unless-stopped
    mem_limit: ${KANOP_MEMORY_LIMIT:-2g}
    env_file: ${KANOP_ENV_FILE:-/etc/kanop/kanop.env}
    environment:
      KANOP_JWT_KEYSTORE: file:/run/kanop/kanop.p12
    ports:
      - "127.0.0.1:${KANOP_HTTP_PORT:-8080}:8080"
    volumes:
      - ${KANOP_KEYSTORE_FILE:-/etc/kanop/kanop.p12}:/run/kanop/kanop.p12:ro
    depends_on:
      postgres:
        condition: service_healthy
        # Without the bundled-db profile the postgres service does not exist and Kanop starts alone.
        required: false

  postgres:
    profiles: ["bundled-db"]
    image: postgres:18-alpine@sha256:b6972e1115a4ff8eba5d7f7d19184926d1e16d7d1136ae1e1a7ebf286da0f015
    restart: unless-stopped
    environment:
      POSTGRES_DB: kanop
      POSTGRES_USER: ${KANOP_DB_USER:-kanop}
      POSTGRES_PASSWORD: ${KANOP_DB_PASSWORD:-}
    volumes:
      - postgres:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d kanop"]
      interval: 5s
      timeout: 5s
      retries: 10

volumes:
  postgres:
```

`KANOP_DB_URL` and the other variables come from the environment file described in
[Deployment](/en/administration/deployment/#docker-image). The file serves twice: `env_file` passes it to the
Kanop container, and `--env-file` gives it to Compose, which fills in the variables of `compose.yml` from it,
such as the password of the bundled database. Run from the folder that holds `compose.yml`:

```bash
docker compose --env-file /etc/kanop/kanop.env up -d
docker compose logs -f kanop
```

Kanop is ready when the log shows `Started KanopApplication`; `docker compose ps` then shows the `kanop`
container as `healthy`.

Compose treats `$` in that file as the start of a variable, so avoid `$` in its values, passwords included.

Five variables change the defaults of the file:

| Variable | Default |
| --- | --- |
| `KANOP_ENV_FILE`, the environment file | `/etc/kanop/kanop.env` |
| `KANOP_KEYSTORE_FILE`, the keystore | `/etc/kanop/kanop.p12` |
| `KANOP_IMAGE`, the image | `ghcr.io/hagnox/kanop:0.17.0` |
| `KANOP_HTTP_PORT`, the port published on `127.0.0.1` | `8080` |
| `KANOP_MEMORY_LIMIT`, the memory limit of the container | `2g` |

When PostgreSQL runs on the Docker host itself, `localhost` in the URL is the container, not the host. Use
`host.docker.internal`, add `extra_hosts: ["host.docker.internal:host-gateway"]` to the `kanop` service on
Linux, and let PostgreSQL accept connections from the Docker network (`listen_addresses` and `pg_hba.conf`).

### Bundled database, for a trial

The profile `bundled-db` adds a PostgreSQL 18 container. Its password is `KANOP_DB_PASSWORD` from the same
environment file, which also sets:

```properties
KANOP_DB_URL=jdbc:postgresql://postgres:5432/kanop
```

```bash
docker compose --env-file /etc/kanop/kanop.env --profile bundled-db up -d
```

Its data is in the volume `kanop-server_postgres`.

:::caution
The bundled container has no backups, no TLS and no tuning. Use it for a trial only, and run production on
your own PostgreSQL server.
:::

### Move to your own server

To keep what was entered during the trial, copy the bundled database to your server. Use PostgreSQL 18 there,
like the bundled container: a dump made by `pg_dump` 18 does not load cleanly into an older server. The machine
that runs `pg_restore` needs the PostgreSQL 18 client tools too. Run the commands from the folder that holds
`compose.yml`, and give `--env-file` the environment file you started Kanop with: `/etc/kanop/kanop.env` below, or
`kanop.env` in that folder if you followed [Getting started](/en/getting-started/).

1. Create the database and the account on your server with the first or the third set-up of
   [Create the database and the account](#create-the-database-and-the-account). The bundled database keeps
   its tables in the `public` schema, and the dump puts them back there.
2. Stop Kanop and dump the bundled database:

   ```bash
   docker compose --env-file /etc/kanop/kanop.env stop kanop
   docker exec kanop-server-postgres-1 pg_dump -U kanop -d kanop -Fc > kanop-trial.dump
   ```

3. Load the dump into the new database, with the account that will own the tables:

   ```bash
   pg_restore -h db.example.org -U kanop -d kanop --no-owner --exit-on-error kanop-trial.dump
   ```

4. In the environment file, point `KANOP_DB_URL` at your server and set its password in `KANOP_DB_PASSWORD`.
   Then start Kanop without the profile, and stop the bundled container:

   ```bash
   docker compose --env-file /etc/kanop/kanop.env up -d
   docker compose --env-file /etc/kanop/kanop.env --profile bundled-db stop postgres
   ```

5. Sign in and check that your projects are there.

The volume `kanop-server_postgres` stays on the host. Keep it until you have a backup of the new database:
removing it, with `docker volume rm kanop-server_postgres`, deletes the trial data for good.
