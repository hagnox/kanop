---
title: Close tasks from GitHub pushes
description: A custom endpoint, called by a GitHub webhook, that closes the tasks named in commit messages.
sidebar:
  label: GitHub push endpoint
---

A developer pushes a commit whose message contains `Closes PAY task 118`. GitHub sends the push to Kanop, and
task 118 of project `PAY` is done. The endpoint that receives the push is a
[scripting extension](/en/integrations/scripting/), on only when `KANOP_SCRIPTING_DIR` is set.

## The endpoint file

Each custom endpoint is one file under `endpoints/`, served at `/api/v1/ext/<path>`. The file says how callers
prove who they are. Here it is the [GitHub signature](/en/integrations/scripting/#github-webhook-signatures):
GitHub signs the body with a shared secret and sends the signature in `X-Hub-Signature-256`.

```json title="config/endpoints/github-push.json"
{
  "name": "github-push",
  "path": "github/push",
  "methods": ["POST"],
  "runAs": "github-bot",
  "auth": {
    "type": "hmac",
    "format": "github",
    "secret": "${GITHUB_PUSH_SECRET}"
  },
  "maxBodyBytes": 1048576,
  "rateLimit": { "requests": 60, "perSeconds": 60 },
  "script": { "file": "github-push.mjs" }
}
```

```bash
export KANOP_ENDPOINT_SECRET_GITHUB_PUSH_SECRET=...   # the same value as the secret of the GitHub webhook
```

Kanop checks the signature before the script runs and answers 401 when it does not match. If the secret's
environment variable is not set, the file is refused when it loads. A push can carry many commits, so
`maxBodyBytes` goes from the 64 KB default up to the 1 MB maximum.

```js title="config/scripts/github-push.mjs"
const CLOSES = /Closes ([A-Z0-9]+) task (\d+)/g;

export default function (input, kanop) {
  if (input.headers['x-github-event'] !== 'push') {
    return { status: 200, body: { ignored: input.headers['x-github-event'] } };
  }
  const closed = [];
  for (const commit of input.body.commits ?? []) {
    for (const [, projectKey, id] of commit.message.matchAll(CLOSES)) {
      const task = kanop.tasks.get(projectKey, Number(id));
      if (task.state !== 'DONE') {
        kanop.tasks.setState(projectKey, task.id, 'DONE');
        closed.push(`${projectKey}/${task.id}`);
      }
    }
  }
  return { status: 200, body: { closed } };
}
```

The number in the message is the task `id` of the REST API. When the webhook is created, GitHub sends a `ping`
event; the script answers it and does nothing else.

## Accounts and permissions

The script acts as `github-bot`, an account created in Kanop like any user. Make it Scrum Master of the
projects whose tasks it closes: a team member only changes the tasks it created, holds, or that nobody holds
yet. The rules of the task board apply too, so a task whose sprint is not in progress cannot be closed.

When Kanop refuses a call, the script fails and GitHub gets a 500 "The script failed". The reason, such as
`FORBIDDEN` or `SPRINT_NOT_IN_PROGRESS`, is in the **Runs** tab of **Settings → Instance → Scripting**.

## On the GitHub side

In the repository, open **Settings → Webhooks → Add webhook**:

- **Payload URL**: `https://kanop.example.org/api/v1/ext/github/push`, with no query string.
- **Content type**: `application/json`. With the default `application/x-www-form-urlencoded`, Kanop answers 400
  "The body must be JSON".
- **Secret**: the value of `KANOP_ENDPOINT_SECRET_GITHUB_PUSH_SECRET`.
- Events: **Just the push event**.

**Recent Deliveries**, in the webhook settings, shows Kanop's answer to each delivery. GitHub waits 10 seconds for
an answer and does not retry a failed delivery.

## What Kanop enforces

- Only `POST` is accepted (405 otherwise). A body over `maxBodyBytes` gets 413, a call beyond the rate limit
  429. A URL with a query string gets 400, because the query is not signed.
- Each delivery is accepted once. GitHub's signature carries no timestamp, so Kanop keeps every accepted body
  for `KANOP_SCRIPTING_DELIVERY_RETENTION_DAYS` (365 days by default) and refuses the same body again with 401,
  even under another `X-GitHub-Delivery` or after a restart. **Redeliver** in GitHub is therefore refused as well,
  also for a delivery whose script failed.
- `X-GitHub-Event`, `X-GitHub-Delivery` and `X-GitHub-Hook-ID` reach the script, but they are not signed.
- After 20 failed authentications in a minute from one client network (an IPv4 address or an IPv6
  /64), refused deliveries included, the endpoint answers 429 without checking the signature. Behind a reverse
  proxy, `KANOP_FORWARD_HEADERS=native`, the default of the `prod` profile, makes that address the client's and
  not the proxy's (see [Custom endpoints](/en/integrations/scripting/#checks-before-the-script)).
- A script slower than its timeout gives 504, any other script error a plain 500.
- The endpoint keeps no session and ignores cookies. Every call is recorded in the run history with the caller
  `signature`, without its body.

From a GitHub Actions step, you can call an endpoint in the `kanop` format instead, which also signs the
timestamp, method, path and query string (see [Signed requests](/en/integrations/scripting/#signed-requests)).
Without scripting, a CI step makes the same change with a personal access token, see
[CI/CD integration](/en/use-cases/ci-cd/).
