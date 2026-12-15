---
title: Operations
description: Back up and restore Kanop, upgrade and roll back, check its health and read its logs.
---

The commands on this page use the container `kanop` of [Deployment](/en/administration/deployment/#docker-image)
and the bundled PostgreSQL container of the [compose file](/en/administration/existing-postgresql/#docker-compose),
`kanop-server-postgres-1`. With the compose file the Kanop container is `kanop-server-kanop-1`, and with the
archive the service is `kanop` under systemd. Adapt the names to your set-up.

## What to back up

Everything Kanop writes while it runs is in the database. The rest are files and secrets you put on the
server: back them up when they change.

| Item | Where it lives | If it is lost |
| --- | --- | --- |
| Database | PostgreSQL, database `kanop` (`KANOP_DB_URL`) | Every project, story, task, comment, account, photo, token and script run is gone |
| Token signing keystore and its password | `KANOP_JWT_KEYSTORE`, `KANOP_JWT_KEYSTORE_PASSWORD` | Every access token, personal or OAuth, is refused: users sign in again and create new tokens |
| Forge encryption key | `KANOP_SCM_ENCRYPTION_KEY` | The forge tokens and webhook secrets stored in the database cannot be read: enter them again on each forge connection |
| Assistant encryption key | `KANOP_ASSISTANT_ENCRYPTION_KEY` (or the forge key when it is empty) | The provider API key stored in the database cannot be read: enter it again on the Assistant page |
| Branding folder | `KANOP_BRANDING_DIR` | The instance shows Kanop's own look |
| Scripting folder | `KANOP_SCRIPTING_DIR` | Hooks, endpoints, schedules and membership mappings stop; their run history stays in the database |
| Single sign-on file and SAML key pair | `SPRING_CONFIG_IMPORT` and the `signing.credentials` files, see [Single sign-on](/en/administration/sso/) | The provider buttons disappear and linked users cannot sign in through them |
| Environment file | for example `/etc/kanop/kanop.env` | Every secret above, the database password and the other settings |

Some state lives in memory only: browser sessions, sign-in attempt counters, live update buffers and the OAuth
authorizations of MCP clients. A restart therefore signs browser users out and makes MCP clients authorize
again. Personal access tokens are in the database and keep working.

A dump holds password hashes and token records, and the keystore signs tokens. Store backups encrypted, and
keep the keystore and the environment file apart from the dumps.

## Back up

Dump the database while Kanop runs: `pg_dump` reads a consistent snapshot. Use the custom format (`-Fc`),
which is compressed and is what `pg_restore` reads, and a `pg_dump` of the server's major version or newer
(18 for the compose file).

With the PostgreSQL container of the compose file:

```bash
docker exec kanop-server-postgres-1 pg_dump -U kanop -d kanop -Fc > kanop-$(date +%F).dump
```

With a PostgreSQL server of your own, and the password in `~/.pgpass`:

```bash
pg_dump -h db.example.org -U kanop -d kanop -Fc -f kanop-$(date +%F).dump
```

Then copy the files of the table above: keystore, folders, single sign-on files and environment
file. Run both from the same job, at least daily and right before every upgrade, and keep several days of
dumps.

Replace `kanop-2026-11-18.dump` in the examples with the filename of your backup.
[pg_restore --list](https://www.postgresql.org/docs/18/app-pgrestore.html) lists the archive contents.
The message `readable` confirms that the table of contents is readable. To verify the data, test the
restore in an empty database on an isolated instance.

```bash
pg_restore --list kanop-2026-11-18.dump > /dev/null && echo readable
```

## Restore

A restore replaces everything written since the dump. Restore into an empty database, then start Kanop with
the same keystore, forge key and environment as the backup.

:::caution
Keep the current database until you have verified the restored data. The commands below rename it to
`kanop_old`. Check that the name is available and that you have selected the right backup before stopping Kanop.
:::

1. Stop Kanop: `docker stop kanop`, `docker compose stop kanop` from the folder of the compose file, or
   `systemctl stop kanop` with the archive.
2. Make room for an empty database. Rename the current one rather than drop it: it stays your way back until
   the restore is checked.

   On your own server, these commands use the PostgreSQL superuser `postgres`. With separate accounts,
   replace `-O kanop` with `-O kanop_owner` and run `pg_restore` with `-U kanop_owner` in step 3.

   ```bash
   psql -h db.example.org -U postgres -d postgres -c 'alter database kanop rename to kanop_old'
   createdb -h db.example.org -U postgres -O kanop kanop
   ```

   In the bundled container, whose `kanop` account is a superuser:

   ```bash
   docker exec kanop-server-postgres-1 psql -U kanop -d postgres -c 'alter database kanop rename to kanop_old'
   docker exec kanop-server-postgres-1 createdb -U kanop kanop
   ```

   The new database belongs to the account that loads the dump, `kanop` here, or `kanop_owner` with
   [separate accounts](/en/administration/existing-postgresql/#separate-migration-and-runtime-accounts): the
   dump holds the schema and its rights, and that account creates them again.

3. Load the dump with that account:

   ```bash
   pg_restore -h db.example.org -U kanop -d kanop --no-owner --exit-on-error kanop-2026-11-18.dump
   ```

   In the bundled container:

   ```bash
   docker exec -i kanop-server-postgres-1 pg_restore -U kanop -d kanop --no-owner --exit-on-error < kanop-2026-11-18.dump
   ```

4. Put the files back at the paths the environment names.
5. Start Kanop with the image or archive of the version that made the dump (see [Roll back](#roll-back)), then
   check [the probes](#health-and-probes) and sign in.

Once Kanop works on the restored data, drop the old database (`drop database kanop_old`) when you no longer
need it.

The dump records its schema version, so Kanop starts on it without migrating. A restore with another keystore
works too, but every access token issued before is then refused.

## Upgrade

Kanop migrates its database itself at startup, before it serves requests, and only forward. Run one instance
at a time: stop the old one before the new one starts.

1. Read the [upgrade notes](/en/administration/upgrade-notes/) of every version since yours, and prepare the
   settings they ask for.
2. Back up the database and the files, as above. This dump is your way back.
3. Pull the image of the new version, for example `ghcr.io/hagnox/kanop:0.17.1`. With the archive, unpack the
   new version next to the old one, see [Archive](/en/administration/deployment/#archive).
4. Replace the container, with the same environment and mounts:

   ```bash
   docker stop kanop && docker rm kanop
   docker run -d --name kanop --restart unless-stopped --memory 2g -p 127.0.0.1:8080:8080 \
     --env-file /etc/kanop/kanop.env -v /etc/kanop/kanop.p12:/run/kanop/kanop.p12:ro \
     ghcr.io/hagnox/kanop:0.17.1
   ```

   With the compose file, change its image to the new version (or set `KANOP_IMAGE`), then run
   `docker compose --env-file /etc/kanop/kanop.env up -d` from its folder.

   With the archive, unpacked as in [Archive](/en/administration/deployment/#archive), as root:

   ```bash
   tar -xzf kanop-0.17.1.tar.gz -C /opt/kanop
   systemctl stop kanop && ln -sfn kanop-0.17.1 /opt/kanop/current && systemctl start kanop
   ```

5. Follow the log until the migrations are done: a line such as `Successfully applied 1 migration to schema
   "public", now at version v42`, or `Schema "public" is up to date` when the version brings none. Then wait
   for the readiness probe to answer `UP`, and sign in. Under systemd, follow the log with
   `journalctl -u kanop -f`.

When the new version refuses to start, its log says why: a missing setting, a failed
migration. Fix it and start again, or roll back.

## Roll back

Going back to the previous version means going back to the dump taken before the upgrade. Stop the new
version, [restore](#restore) that dump into an empty database, and start the previous image, or point
`/opt/kanop/current` back at the previous folder of the archive. What users wrote after the upgrade is lost.

Never start the previous version on the upgraded database. From 0.9.0 on, Kanop refuses to start on a database
migrated by a newer version. It stops before migrating anything, and its log names both versions and points
here:

```text
ERROR ... o.t.kanop.config.NewerSchemaCheck : The database schema is at version 43, newer than version 42, the latest this version of Kanop knows: a newer Kanop migrated it. Start that newer version, or restore the backup taken before the upgrade, see the Roll back section of the Operations page (administration/operations/#roll-back).
```

Versions older than 0.9.0 do not refuse. They start with only this warning in their log, and can then fail on
tables they do not know, or damage data:

```text
Schema "public" has a version (42) that is newer than the latest available migration (41) !
```

## Health and probes

These endpoints are public and give no detail beyond the status. A status other than `UP` comes with HTTP 503.

| Endpoint | Answers `UP` when | Use it for |
| --- | --- | --- |
| `GET /actuator/health/liveness` | the application runs | restarting a stuck container (liveness probe) |
| `GET /actuator/health/readiness` | the application has started and accepts requests | sending traffic to it (readiness probe, load balancer) |
| `GET /actuator/health` | the application runs and reaches its database | the image's own health check, external monitoring |

They answer on the main port, whether or not a [management port](#metrics) is set. The Docker image checks
`/actuator/health` every 10 seconds on its own.

With Kubernetes, for example, a startup probe leaves time for the migrations of an upgrade:

```yaml
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
startupProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  failureThreshold: 30
  periodSeconds: 5
```

## Metrics

Kanop serves metrics only on a separate management port. Set `KANOP_MANAGEMENT_PORT` to a free port other
than the server port, `9090` for example. Kanop then starts a second HTTP server on that port, which serves:

- `GET /actuator/prometheus`, the metrics in the Prometheus text format, without authentication;
- `GET /actuator/health` and its `liveness` and `readiness` groups, as on the main port.

Any other path answers 404 there, and `/actuator/prometheus` always answers 404 on the main port. The
management server listens on `KANOP_MANAGEMENT_ADDRESS`, `127.0.0.1` by default, so only the host itself can
scrape it. The Docker image sets `0.0.0.0`, since a published container port does not reach the loopback
address of the container. Kanop refuses to start when `KANOP_MANAGEMENT_PORT` is the server port or `-1`.

:::caution
The management port has no authentication. Open it to your monitoring network only: never route it through the
reverse proxy and never publish it to the internet. With Docker, publish it on the loopback address or keep it
on a network that only Prometheus joins.
:::

```bash
docker run -d --name kanop --env-file /etc/kanop/kanop.env \
  -e KANOP_MANAGEMENT_PORT=9090 \
  --memory 2g -p 127.0.0.1:8080:8080 -p 127.0.0.1:9090:9090 ghcr.io/hagnox/kanop:0.17.0
```

With the [compose file](/en/administration/existing-postgresql/#docker-compose), add
`KANOP_MANAGEMENT_PORT=9090` to the environment file and `"127.0.0.1:9090:9090"` under `ports:` of the `kanop`
service.

A Prometheus scrape job:

```yaml
scrape_configs:
  - job_name: kanop
    metrics_path: /actuator/prometheus
    scrape_interval: 30s
    static_configs:
      - targets: ["kanop.internal:9090"]
```

| Area | Metrics |
| --- | --- |
| JVM and process | `jvm_memory_used_bytes`, `jvm_memory_max_bytes`, `jvm_gc_pause_seconds`, `jvm_threads_live_threads`, `process_cpu_usage`, `process_uptime_seconds` |
| HTTP requests | `http_server_requests_seconds` (count, sum, max) by `method`, `status`, `outcome`, `exception` and `uri` |
| Database pool | `hikaricp_connections_active`, `_idle`, `_pending`, `_max`, `hikaricp_connections_acquire_seconds`, `hikaricp_connections_timeout_total` |
| Live updates | `kanop_sse_connections`, the event streams open on this instance, see [Live updates](/en/administration/configuration/#live-updates) |

The `uri` label is the route of the request, such as `/api/v1/projects/{id}/stories`, never the address that
was called. Requests that match no route count as `NOT_FOUND` or `UNKNOWN`, and the web pages and their files
as `/**`. No label holds a user name, an email address, an id or a project name.

Good starting points for alerts: `hikaricp_connections_pending` above zero for several minutes (the pool is
too small for the load, see [Connection pool](/en/administration/existing-postgresql/#connection-pool)), a
rising share of `status="5xx"` requests, and `jvm_memory_used_bytes{area="heap"}` close to
`jvm_memory_max_bytes`.

Without the management port, watch the instance from outside: the probes above, the container's CPU and
memory (`docker stats`, or your orchestrator), and PostgreSQL's own statistics. Set Kanop's memory with
`JAVA_TOOL_OPTIONS`, for example `-Xmx1g` in a container limited to 2 GB, see
[Sizing](/en/administration/production-checklist/#sizing).

## Logs

Kanop writes its log to the standard output, one line per event:

```text
2026-11-18T09:12:03.512+01:00  INFO 1 --- [kanop] [           main] o.t.kanop.KanopApplication               : Started KanopApplication in 41.236 seconds (process running for 43.018)
```

- With Docker, read it with `docker logs kanop` (`-f` to follow, `--since 1h` to narrow). Set the Docker
  logging driver and its rotation (`--log-opt max-size=50m --log-opt max-file=5`), or ship the log to your log
  system.
- Under systemd, it goes to the journal: `journalctl -u kanop`.
- To also write a file, set `LOGGING_FILE_NAME=/var/log/kanop/kanop.log`, in a folder the Kanop account can
  write to. The file rolls over at 10 MB and is kept 7 days.
- For more detail, set `LOGGING_LEVEL_ORG_TBOUNSIAR_KANOP=DEBUG` for all of Kanop, or the package of one
  area, for example `LOGGING_LEVEL_ORG_TBOUNSIAR_KANOP_SCRIPTING=DEBUG`, and restart.

Kanop never logs passwords, tokens, SAML assertions or the request bodies of the sign-in endpoints. Lines worth
an alert: `ERROR` and Flyway warnings at startup.
