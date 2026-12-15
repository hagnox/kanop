---
title: Scripting extensions
description: File-based JavaScript and TypeScript scripts for event hooks, custom endpoints, scheduled jobs and membership reconciliation.
sidebar:
  label: Scripting extensions
---

Scripts let Kanop call other tools when something changes, answer inbound webhooks, run jobs on a schedule
and take project memberships from an IDM. They are JavaScript or TypeScript files, run by GraalJS inside the
Kanop process in a sandbox with no access to the file system, the network, processes or Java. Every call a
script makes to Kanop goes through the same services and permission checks as the REST API.

## Enable scripting

Scripting stays off, and no script engine starts, until `KANOP_SCRIPTING_DIR` points to a configuration
folder.

| Variable | Purpose | Default |
| --- | --- | --- |
| `KANOP_SCRIPTING_DIR` | Configuration folder | empty (scripting off) |
| `KANOP_SCRIPTING_RELOAD` | `manual`: files are read at start-up and on an administrator reload; `watch`: reloaded when a file changes (for development) | `manual` |
| `KANOP_SCRIPTING_HISTORY_DAYS` | Days of run history and finished jobs kept in the database | `30` |
| `KANOP_SCRIPT_SECRET_<NAME>` | Value of the secret `<NAME>` that scripts may use | none |
| `KANOP_ENDPOINT_SECRET_<NAME>` | Value of the secret `<NAME>` an endpoint file checks callers with | none |

The limits below are ceilings set by the deployment, as properties under `kanop.scripting.limits`. The
configuration folder can lower them, never raise them. They are sized for a standard JDK 25, where GraalJS
runs in interpreter mode; a GraalVM JDK runs the same scripts faster.

| Property | Default |
| --- | --- |
| `kanop.scripting.limits.statements` | `50000000` statements per run |
| `kanop.scripting.limits.timeout` | `30s` per run |
| `kanop.scripting.limits.sync-timeout` | `3s` for validation hooks |
| `kanop.scripting.limits.http-timeout` | `10s` per outbound request |
| `kanop.scripting.limits.http-max-response-bytes` | `1048576` |

Each node also bounds how many scripts run at once and how much one allocation can take. These properties
cannot be set in the configuration folder.

| Property | Default |
| --- | --- |
| `kanop.scripting.limits.max-concurrent-runs` | `8` runs at once (hooks, endpoints, schedules and mappings together) |
| `kanop.scripting.limits.run-wait` | `1s` to wait for a free run before giving up |
| `kanop.scripting.limits.max-typed-array-length` | `1048576` elements per typed array, bytes per `ArrayBuffer` |
| `kanop.scripting.limits.max-string-length` | `16777216` characters per string |
| `kanop.scripting.workers` | `4` async hook jobs at once |
| `kanop.scripting.jobs-per-project` | `1` async hook job at once per project |

When no run is free within `run-wait`, an endpoint answers 503 `TEMPORARILY_UNAVAILABLE` with
`Retry-After`, a validation hook refuses the change the same way, and an async job waits for its turn without
using up a retry.

On a standard JDK the script engine has no memory limit per script. A script that builds large arrays or
objects is only stopped by the statement and time limits, so keep `max-concurrent-runs` at a level the heap
can hold.

## The configuration folder

Scripts and their configuration live in files only, never in the database. Only the people who can change
the deployment configuration can add a script, and the folder can be versioned and reviewed like any other
configuration.

```text
config/
  kanop-scripting.json   allowed outbound hosts, secret names, default limits
  hooks/*.json           react to events
  endpoints/*.json       custom HTTP endpoints under /api/v1/ext/
  schedules/*.json       scripts run on a cron
  mappings/*.json        project memberships from another system
  schemas/*.json         optional JSON schemas for endpoint bodies
  scripts/**             .js, .mjs and .ts files, and the code they import
```

Each JSON file has a `name` (letters, digits, `.`, `_`, `-`) and a `script`. Choose one of these two
forms for the `script` part of your configuration.

To load `scripts/crm-sync.mjs`, give its path relative to `scripts/`.

```json
{ "script": { "file": "crm-sync.mjs" } }
```

To embed the script in the configuration, put the code in `source`. Replace the comment with your logic.

```json
{ "script": { "type": "text/javascript", "source": "export default function (input, kanop) { /* your code */ }" } }
```

A script is an ES module whose default export is a function `(input, kanop)`. It runs synchronously: no
`async`, no `await`, no timers. Relative imports between files of `scripts/` work. Kanop transpiles TypeScript
(`.ts` files, or `"type": "text/typescript"` for inline code) by stripping the types, without type checking.
The type definitions of the `kanop` object are in the repository, in
`backend/src/main/resources/scripting/kanop.d.ts`; copy that file
next to your scripts for completion in your editor.

Each file is validated on its own. An invalid file is reported as an error and left out, and the others keep
working: bad JSON, an unknown key or event, a missing `runAs`, a script syntax error, a path outside
`scripts/`, a symbolic link. Errors are listed on the administration page and in the logs.

`kanop-scripting.json` is optional:

```json title="config/kanop-scripting.json"
{
  "http": {
    "allowedHosts": ["slack.com", "jira.example.org"],
    "internalHosts": ["http://idm.internal:8089"]
  },
  "secrets": {
    "SLACK_BOT_TOKEN": ["slack.com"],
    "JIRA_TOKEN": ["jira.example.org"]
  },
  "limits": { "statements": 2000000, "timeoutMs": 10000 }
}
```

- `allowedHosts`: host names scripts may call, `host` or `host:port` for https, `http://host[:port]` to also
  allow plain http for that host. They must resolve to public internet addresses. IP addresses are refused.
  Without the lists, scripts cannot call out.
- `internalHosts`: hosts of your own network, written the same way. They may also resolve to loopback,
  private (10/8, 172.16/12, 192.168/16, 100.64/10) or IPv6 unique local (fc00::/7) addresses. Link-local
  addresses, such as a cloud metadata service on 169.254.169.254, are refused for every host.
- `secrets`: the secrets scripts may use, each with the hosts it may be sent to. Each value is read from the
  environment variable `KANOP_SCRIPT_SECRET_<NAME>`, never from a file or from Spring properties. A host
  listed here must be in `allowedHosts` or `internalHosts`, else the file is rejected. A list of names
  without hosts (`["JIRA_TOKEN"]`, the older form) is still read, but such a secret is sent nowhere.
  Endpoint secrets live in `KANOP_ENDPOINT_SECRET_<NAME>`, out of reach of the scripts.
- `limits`: defaults for every script; each hook, endpoint, schedule or mapping can lower them with its own
  `limits` block.

## Execution identity

Every hook, endpoint and schedule file names, in `runAs`, the account its script acts as: the username of an
enabled Kanop user who is not an administrator. Create a technical account for it, such as `slack-bot`, and
give it the project roles it needs. The script can do exactly what that user can do. A file without `runAs`,
or naming an unknown, disabled or administrator account, is rejected.

An endpoint authenticated with a Kanop token can use `"runAs": "caller"` to act as the calling user. An
administrator who calls such an endpoint gets 403, so that a script never acts with administrator rights.

Mapping scripts run without a Kanop user and can neither read nor change Kanop data. They fetch the desired
state from the other system and return it, and Kanop applies it.

## The kanop object

| Call | Returns |
| --- | --- |
| `kanop.projects.get(projectKey)` | the project |
| `kanop.stories.get(projectKey, id)` | a story |
| `kanop.stories.update(projectKey, id, fields)` | the story, with the given fields changed |
| `kanop.stories.setState(projectKey, id, state)` | the story; state `SUGGESTED`, `ACCEPTED`, `IN_PROGRESS` or `DONE` |
| `kanop.tasks.get(projectKey, id)` | a task |
| `kanop.tasks.update(projectKey, id, fields)` | the task |
| `kanop.tasks.setState(projectKey, id, state)` | the task; state `TODO`, `IN_PROGRESS` or `DONE` |
| `kanop.features.get(projectKey, id)`, `kanop.features.list(projectKey)` | a feature, all features |
| `kanop.features.update(projectKey, id, fields)` | the feature |
| `kanop.comments.add(projectKey, targetType, targetId, body)` | the comment; target `STORY`, `TASK` or `FEATURE` |
| `kanop.http.request({method, url, headers, body, auth})` | `{status, headers, body}` |
| `kanop.log.info(message)`, `kanop.log.warn(message)` | written to the Kanop log |
| `kanop.now()` | the current time, ISO 8601 |

Ids are the `id` fields of the REST API, not the numbers shown on cards, and objects have the same fields as
in the REST API. A call the `runAs` user is not allowed to make throws an error.

`kanop.http.request` only reaches allowed hosts. It does not follow redirects: the script gets the 3xx
response. Response cookies are dropped. A JSON `body` is sent as JSON, and a JSON response is parsed. One
timeout covers the whole call: name lookup, connection, TLS handshake, headers and body.

Kanop resolves the host name, checks every address it resolves to and connects to the checked address. A DNS
answer that changes between the check and the call therefore cannot send the request elsewhere.

To authenticate, name a declared secret. Kanop adds the header itself, only for a host the secret is bound
to, and the script never sees the value:

```js
const response = kanop.http.request({
  method: 'POST',
  url: 'https://jira.example.org/rest/api/2/issue',
  body: { fields: { project: { key: 'PAY' }, summary: 'Defect from Kanop' } },
  auth: { secret: 'JIRA_TOKEN' }, // Authorization: Bearer <value>
});
```

`auth` also takes `scheme` (default `Bearer`, empty for the raw value) and `header` (default
`Authorization`). A secret value that comes back in a response, an error or a log line is replaced by
`[secret]`.

A refused call throws an error the script can catch; its message starts with the reason:

| Message | Cause |
| --- | --- |
| `HTTP_HOST_NOT_ALLOWED: <host>` | the host is in neither list, or the URL is an IP address |
| `HTTP_ADDRESS_NOT_ALLOWED: <host>` | the host resolves to an address it may not reach (a private address for an allowed host, a link-local or reserved one for any host) |
| `HTTP_HOST_UNRESOLVED: <host>` | the name does not resolve |
| `SECRET_NOT_ALLOWED: <name> to <host>` | the secret is not bound to that host |
| `HTTP_TIMEOUT` | the call did not finish in time |

## Event hooks

```json title="config/hooks/sprint-closed-slack.json"
{
  "name": "sprint-closed-slack",
  "on": "sprint.closed",
  "mode": "async",
  "runAs": "slack-bot",
  "filter": { "projectKeys": ["PAY"] },
  "script": { "file": "sprint-closed-slack.mjs" }
}
```

| Key | Values |
| --- | --- |
| `on` | `story.created`, `story.updated`, `story.deleted`, `story.stateChanged`, `task.created`, `task.updated`, `task.deleted`, `task.stateChanged`, `feature.created`, `feature.updated`, `feature.deleted`, `sprint.activated`, `sprint.closed`, `release.activated`, `release.closed`, `comment.added` |
| `mode` | `async` or `sync` |
| `filter` | optional: `projectKeys`, `state`, `from`, `to` (lists; empty matches everything). Without `projectKeys`, the hook gets the events of every project its `runAs` user can read |
| `retry` | async only: `max` retries (default 5, up to 20) and `backoffSeconds` (default 30) |

The script receives `{event, projectId, projectKey, actor, <entity>, from, to}`. `actor` is the username
behind the change, `<entity>` is the story, task, feature, sprint, release or comment as the REST API returns
it, and `from` and `to` are the previous and new states of a state change.

A hook only gets the data of projects its `runAs` user can read; without `projectKeys`, it ignores the other
projects. A hook whose `projectKeys` name a project its `runAs` user cannot read is misconfigured: an async
hook leaves a dead job `PROJECT_NOT_VISIBLE` without the event data, and a sync hook refuses the change. The
check is made again when a job runs, so a job whose `runAs` user has lost the project does not run.

### Async hooks

An async hook runs after the change is committed. The event is written to a job queue in the database in the
same transaction, then a worker runs the script. Jobs run oldest first on a few workers, one at a time per
project (`kanop.scripting.jobs-per-project`), so a project producing many events does not hold up the others.

A failing run is retried with an exponential backoff and marked dead after the last retry; an administrator
can queue a dead job again. Each `kanop.*` call of an async script is its own transaction, so a script that
fails halfway keeps the changes it already made.

### Sync hooks

A sync hook validates a change before it is saved, only on `created` and `updated` events of a `story`, a
`task` or a `feature`. It is read-only and has a short timeout. To refuse the change it returns
`{reject: "message"}`, and the caller gets 422 `SCRIPT_REJECTED` with the message as plain text, 300
characters at most. A sync hook that fails or times out refuses the change too.

A sync hook file that does not load (invalid JSON, unknown or disabled `runAs`, script error) refuses the
changes it would have checked until the file is fixed or removed, and the **Files** tab says so. Kanop does not
keep running an earlier version: the files are the reference, and a restart would lose it anyway. When the
JSON itself cannot be read, the event and filter of the previously loaded version decide which changes are
refused. Removing the file removes the check.

The change waits while a sync hook runs. In the test suite a simple validation takes 10 to 20 milliseconds.
The worst case is `run-wait` plus `sync-timeout` plus one second to stop the script, 5 seconds with the
defaults.

```json title="config/hooks/story-needs-description.json"
{
  "name": "story-needs-description",
  "on": "story.created",
  "mode": "sync",
  "runAs": "kanop-rules",
  "script": {
    "source": "export default function (input) { return input.story.description ? {} : { reject: 'A story needs a description' }; }"
  }
}
```

Changes made by a script trigger hooks too, up to three levels deep. This applies to both modes.

## Custom endpoints

An endpoint file serves a script at `/api/v1/ext/<path>`. Path segments can be variables (`{name}`), passed
to the script in `input.params`. `{projectKey}` is checked against the projects the caller can see.

```json title="config/endpoints/project-summary.json"
{
  "name": "project-summary",
  "path": "projects/{projectKey}/summary",
  "methods": ["GET"],
  "auth": { "type": "kanop", "roles": ["PRODUCT_OWNER", "SCRUM_MASTER"] },
  "runAs": "caller",
  "script": { "file": "project-summary.mjs" }
}
```

```js title="config/scripts/project-summary.mjs"
export default function (input, kanop) {
  const project = kanop.projects.get(input.params.projectKey);
  return { status: 200, body: { name: project.name, caller: input.caller } };
}
```

Every endpoint declares how callers authenticate, in `auth`; a file without it is rejected.

- `kanop`: a signed-in session (with its CSRF token) or a bearer token with the scope `kanop.api`. `roles`
  optionally requires project roles in the `{projectKey}` of the path.
- `hmac`: a signature of the request (see [Signed requests](#signed-requests)) in `header`, with a shared
  `secret`, and the time of the signature in `timestampHeader`, which is required. Options: `algorithm`
  (`HmacSHA256`, `HmacSHA384`, `HmacSHA512`), `encoding` (`hex` or `base64`), `prefix` (for example
  `sha256=`) and `toleranceSeconds`, the accepted clock difference (default 300). A signed request is
  accepted once. With `"format": "github"`, the endpoint takes GitHub's signature of the body instead
  (see [GitHub webhook signatures](#github-webhook-signatures)).
- `bearer-secret`: `Authorization: Bearer <secret>`, for internal networks, optionally limited to
  `allowedIps` (exact addresses).

Endpoint secrets are written `"${NAME}"` and read from `KANOP_ENDPOINT_SECRET_<NAME>`; a file whose secret is
not set is rejected. Two `hmac` endpoints cannot share a secret. Scripts never see these values: their own
secrets come from `KANOP_SCRIPT_SECRET_<NAME>` only.

The script receives `{method, path, params, query, headers, body, caller}` and returns
`{status, headers, body}` with a status from 200 to 499.

- Incoming `headers` hold only `content-type`, `accept`, `user-agent`, `x-request-id` and `x-correlation-id`,
  plus `x-github-event`, `x-github-delivery` and `x-github-hook-id` on a `github`-format endpoint.
- Of the returned headers, only `Location`, `Cache-Control`, `ETag`, `X-Request-Id` and `Retry-After` are
  kept, without their control characters, and `Location` only when it is a path on this server or a URL under
  `KANOP_PUBLIC_URL`.

A `GET` run is read-only: a `kanop.*` call that changes data fails, and the caller gets 500. A browser sends
a GET without a CSRF token, so without this rule another site could make a signed-in user change data through
the endpoint.

### Signed requests

The client of an `hmac` endpoint signs five lines joined by a line feed (`\n`), with nothing after the body:

```text
<timestamp>
<method>
<path>
<query>
<body>
```

- `timestamp`: Unix time in seconds, the value sent in `timestampHeader`.
- `method`: `GET`, `POST`, `PUT`, `PATCH` or `DELETE`.
- `path`: the path from `/api/v1/ext/` on, with the values of its variables, for example
  `/api/v1/ext/projects/PAY/import`. A context path or proxy prefix in front of it is not signed.
- `query`: the query string exactly as sent, without `?`; empty when there is none. Kanop does not decode or
  sort it, so sign the string that is in the URL.
- `body`: the raw body, empty for a request without one.

A signature is valid for one method, path and query, once, within `toleranceSeconds` of its timestamp. A
sender that signs only the body, such as a GitHub webhook, calls a `github`-format endpoint instead (below).

With `"header": "X-Kanop-Signature"`, `"prefix": "sha256="` and `"timestampHeader": "X-Kanop-Timestamp"`:

```bash
path=/api/v1/ext/projects/PAY/import
query='mode=full'
body='{"items": []}'
ts=$(date +%s)
sig=$(printf '%s\nPOST\n%s\n%s\n%s' "$ts" "$path" "$query" "$body" \
  | openssl dgst -sha256 -hmac "$KANOP_IMPORT_SECRET" | sed 's/^.* //')
curl -X POST "https://kanop.example.org$path?$query" \
  -H 'Content-Type: application/json' \
  -H "X-Kanop-Timestamp: $ts" -H "X-Kanop-Signature: sha256=$sig" \
  --data-binary "$body"
```

For `"encoding": "base64"`, replace `| sed 's/^.* //'` with `-binary | base64`. The same request from Node.js:

```js
import { createHmac } from 'node:crypto';

const path = '/api/v1/ext/projects/PAY/import';
const query = new URLSearchParams({ mode: 'full' }).toString();
const body = JSON.stringify({ items: [] });
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = createHmac('sha256', process.env.KANOP_IMPORT_SECRET)
  .update([timestamp, 'POST', path, query, body].join('\n'))
  .digest('hex');

await fetch(`https://kanop.example.org${path}?${query}`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Kanop-Timestamp': timestamp,
    'X-Kanop-Signature': `sha256=${signature}`,
  },
  body,
});
```

### GitHub webhook signatures

GitHub, and senders with the same scheme, sign the raw body only: `X-Hub-Signature-256: sha256=<hex of the
HMAC-SHA256 of the body>`. An `hmac` endpoint takes that format with `"format": "github"` (`"kanop"`, the
default, is the format above):

```json title="config/endpoints/github-push.json"
{
  "name": "github-push",
  "path": "github/push",
  "methods": ["POST"],
  "runAs": "github-bot",
  "auth": { "type": "hmac", "format": "github", "secret": "${GITHUB_PUSH_SECRET}" },
  "script": { "file": "github-push.mjs" }
}
```

Since nothing but the body is signed:

- The header, algorithm and encoding are fixed: `header`, `algorithm`, `encoding`, `prefix`,
  `timestampHeader` and `toleranceSeconds` are rejected at load, and so are path variables and any method
  other than `POST`.
- A call with a query string gets 400 `INVALID_REQUEST`, so the script's `params` and `query` are always empty.
- The signature has no timestamp, so each accepted body is kept in the database, as a digest of its signature,
  for `kanop.scripting.delivery-retention-days` (`KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS`, default 365): the
  same body is refused with 401 until then, under any `X-GitHub-Delivery` (that header is not signed), after a
  restart and on another instance. A body is accepted when its signature is checked, before the script runs,
  so a delivery whose script failed is not run again. After the retention, a captured delivery would be
  accepted once more: rotate the secret if one may have leaked.
- `X-GitHub-Event`, `X-GitHub-Delivery` and `X-GitHub-Hook-ID` reach the script in `headers`, unsigned.

See [Close tasks from GitHub pushes](/en/use-cases/github-webhook/) for the GitHub settings.

### Checks before the script

Before the script runs, Kanop checks the request in this order:

| Check | Answer |
| --- | --- |
| unknown path | 404 |
| method not in `methods` | 405 with `Allow` |
| `github` format only: a query string | 400 `INVALID_REQUEST` |
| body larger than `maxBodyBytes` (default 64 KB, up to 1 MB) | 413 `PAYLOAD_TOO_LARGE` |
| `hmac` and `bearer-secret` only: 20 failed authentications on this endpoint from the client address within a minute | 429 `RATE_LIMITED` with `Retry-After` |
| authentication | 401 `UNAUTHENTICATED`, the same for every failure |
| `runAs: caller` called by an administrator | 403 `FORBIDDEN` |
| project of the path, then `roles` | 404 `PROJECT_NOT_FOUND`, 403 |
| `rateLimit` (`{requests, perSeconds}`) | 429 `RATE_LIMITED` with `Retry-After` |
| body not JSON, or not matching `schema` (a file under `schemas/`) | 400 |
| script slower than its timeout | 504 `SCRIPT_TIMEOUT` |
| script error, or status outside 200-499 | 500 `SCRIPT_ERROR`, "The script failed" |

The schema check supports `type`, `required`, `properties`, `additionalProperties` (boolean), `items`,
`enum`, `minLength`, `maxLength`, `minimum`, `maximum`, `minItems` and `maxItems`; a schema with other
keywords is rejected. Every call is recorded in the run history, without its body or headers.

Failed authentications are counted per endpoint. They never block another endpoint, nor sessions and tokens
on `kanop` endpoints. A refused replay counts as a failed authentication. This limit and the rate limit of
signed callers count an IPv6 client as its /64 network, so changing address inside it does not reset them.

Behind a reverse proxy, every request comes from the proxy's address. `allowedIps`, the failed
authentication limit and the rate limit of signed callers would then see a single client, and one sender of
bad signatures would block an endpoint for everyone.

With `KANOP_FORWARD_HEADERS=native`, the default of the `prod` profile, Kanop takes the client address from
`X-Forwarded-For`, but only when the request comes from a trusted proxy. By default the trusted proxies are
the private, loopback and link-local ranges. When other hosts of those ranges can reach Kanop directly, name
the proxies with `SERVER_TOMCAT_REMOTEIP_INTERNALPROXIES`, a CIDR list or a regular expression such as
`10.0.4.12/32`. The proxy must append the client address to `X-Forwarded-For`; with nginx,
`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. With `none`, the default without `prod`,
forwarded headers are ignored. See [Deployment](/en/administration/deployment/#behind-a-reverse-proxy).

## Schedules

```json title="config/schedules/nightly-report.json"
{
  "name": "nightly-report",
  "cron": "0 0 3 * * *",
  "zone": "Europe/Paris",
  "runAs": "report-bot",
  "script": { "file": "nightly-report.mjs" }
}
```

`cron` has six fields: second, minute, hour, day of month, month, day of week. `zone` defaults to the server
time zone. The script receives `{trigger, schedule, firedAt}`, where `trigger` is `cron` or `manual`. A
schedule never runs twice at the same time, and an administrator can run it on demand.

## Membership mappings

A mapping turns teams defined in another system into project memberships. Its script returns the desired
state and Kanop applies the difference. [Project roles from an IDM or PAM](/en/use-cases/entitlement-reconciliation/)
walks through a complete example.

```json title="config/mappings/idm-teams.json"
{
  "name": "idm-teams",
  "triggers": ["login", "schedule:0 0 4 * * *"],
  "script": { "file": "idm-teams.mjs" }
}
```

| Key | Values |
| --- | --- |
| `triggers` | `login` (at each single sign-on login) and/or `schedule:<cron>` |
| `zone` | time zone of the cron, default the server's |
| `dryRun` | `true`: compute and record the report, never apply it |
| `maxRemovals` | removal guard, default `{"percent": 20, "count": 5}`; `-1` disables it |

The name `scim` is reserved for the team members set by [provisioning](/en/administration/provisioning/); a
mapping with that name is refused.

The script returns `{memberships: [{user, projectKey, roles}]}`. `roles` is one of the role sets allowed in
the Members tab. `user` is one of:

- `{issuer, subject}`, the single sign-on identity, the safest key;
- `{username}`;
- `{email}`, which matches only the address an identity provider asserted at the last sign-in through a
  linked identity (with OIDC only when `email_verified` is set; with SAML, the email attribute), ignoring
  case.

An `{email}` entry never matches the address of the account itself. Kanop does not verify that address, so
an account registered with a colleague's address would otherwise get the colleague's roles. The entry is
ignored when no account, or more than one, has that asserted address, and an address the provider stops
asserting stops matching at the next sign-in.

On a login run the script receives `{trigger: "login", provider, user, claims}`, with the OIDC claims or SAML
attributes, and may only return memberships of the user who signs in. A scheduled run receives
`{trigger: "schedule"}` and returns the memberships of everyone.

Rules applied by Kanop:

- Each membership records its source. A mapping adds, changes and removes only the memberships it created.
  A user who already has a membership set by hand, or by another mapping, in that project is reported as a
  conflict and left alone.
- A managed membership shows **Managed by** `<mapping>` in the **Members** tab and cannot be edited by hand; the
  REST API and the MCP tools answer 409 `MANAGED_BY_MAPPING`. If the mapping file is removed, its memberships
  become ordinary manual ones.
- Archived projects and unknown project keys are skipped. A project keeps its last Product Owner. Invalid
  role sets are skipped.
- Product Owner and Stakeholder are written on the project, Scrum Master and Team member on the project's
  [team](/en/user-guide/projects-and-roles/#teams), so they apply to every project of that team. Two
  different team roles for the same user in projects of one team are an invalid role set.
- One invalid entry in the output, or a failed call to the other system, changes nothing.
- The removal guard refuses a run that would remove more than 20 % and more than 5 of the mapping's
  memberships: nothing is applied and the run is marked failed.
- A login mapping never blocks the login; it has a timeout of at most 5 seconds.

## Administration

Administrators open **Settings → Instance → Scripting** from the user menu. The entry only appears when
`KANOP_SCRIPTING_DIR` is set; without it, the address of the page opens **Users**. The header shows the engine
and a **Reload** button, above four tabs:

- **Files**: every configuration file with its status and error message. Error messages, script logs and job
  errors are reduced to one line without control characters.
- **Runs**: the history of hook, endpoint, schedule and mapping runs, filtered by kind, name and status.
- **Jobs**: the async hook queue, with **Retry** on failed and dead jobs.
- **Mappings**: **Dry run** shows what a scheduled mapping would add, change or remove, and **Apply** runs it.
  Schedules have a **Run now** button.

Administrators have the same operations under `/api/v1/admin/scripting`, with a browser session or a bearer
token with `kanop.api`. No endpoint returns script source or secret values. When scripting is off, the status
says so and the other endpoints answer 409 `SCRIPTING_DISABLED`.

| Method and path | Purpose |
| --- | --- |
| `GET /status` | files with their status, engine, reload mode |
| `POST /reload` | read the folder again |
| `GET /runs?kind&name&status&page&size` | run history, newest first |
| `GET /jobs?status&page&size` | async hook jobs, without payload |
| `POST /jobs/{id}/retry` | queue a failed or dead job again |
| `POST /schedules/{name}/run` | run a schedule now |
| `POST /mappings/{name}/dry-run` | report of a scheduled mapping, nothing applied |
| `POST /mappings/{name}/run` | run a scheduled mapping and apply it |

## Limits and what is not supported

- Scripts are synchronous; the `kanop` object has no story or task creation and no search.
- A mapping cannot create projects (`createProjects: true` is rejected): create the projects in Kanop first.
- `allowedIps` takes exact addresses, not CIDR ranges. JSON schemas do not support `pattern`.
- Rate limits, the replay protection of the `kanop` format, the removal guard and the schedules are kept per
  instance; only the replay protection of the `github` format is in the database. With several Kanop
  instances, each one applies its own limits and runs the schedules.
- Scripts cannot be written or changed through MCP. The [MCP tools](/en/api/mcp/#tools) of the scripting
  group cover the administration endpoints above, for administrators.
- The archive and the image are about 55 MB larger with the script engine.

Use cases built on these extensions: [push events to other tools](/en/use-cases/outbound-hooks/),
[close tasks from GitHub pushes](/en/use-cases/github-webhook/) and
[roles from an IDM or PAM](/en/use-cases/entitlement-reconciliation/).
