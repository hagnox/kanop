---
title: Push events to Jira, ServiceNow or Slack
description: Event hooks that call other tools when a story, task, sprint or release changes.
sidebar:
  label: Push events to other tools
---

An event hook runs a script when something changes in Kanop, and the script calls another tool. No separate
service has to poll the REST API. Typical uses:

- when a sprint closes, post its velocity to the team's Slack channel;
- when a defect is accepted, create the matching Jira issue;
- when a release is activated, open a ServiceNow change request with its dates.

Hooks are part of the [scripting extensions](/en/integrations/scripting/), which are on only when
`KANOP_SCRIPTING_DIR` is set.

## Post the velocity to Slack when a sprint closes

The Payments team wants the result of each sprint in its Slack channel, without anyone copying it there by hand.
Create a Kanop account `slack-bot` and make it a member of project `PAY`; any role that can read the project
will do. On the Slack side, create an app whose bot token may post to the channel.

In `kanop-scripting.json`, allow the Slack API host and declare the secret. The secret gets its value from the
environment of the Kanop process:

```json title="config/kanop-scripting.json"
{
  "http": { "allowedHosts": ["slack.com"] },
  "secrets": { "SLACK_BOT_TOKEN": ["slack.com"] }
}
```

```bash
export KANOP_SCRIPT_SECRET_SLACK_BOT_TOKEN=...   # the bot token, from your secret store
```

The hook file names the event, the account the script runs as, and the script:

```json title="config/hooks/sprint-closed-slack.json"
{
  "name": "sprint-closed-slack",
  "on": "sprint.closed",
  "mode": "async",
  "runAs": "slack-bot",
  "filter": { "projectKeys": ["PAY"] },
  "retry": { "max": 5, "backoffSeconds": 60 },
  "script": { "file": "sprint-closed-slack.mjs" }
}
```

```js title="config/scripts/sprint-closed-slack.mjs"
export default function (input, kanop) {
  const project = kanop.projects.get(input.projectKey);
  const { index, velocity, capacity } = input.sprint;
  const response = kanop.http.request({
    method: 'POST',
    url: 'https://slack.com/api/chat.postMessage',
    body: { channel: '#payments', text: `${project.name}: sprint ${index} closed, ${velocity} of ${capacity} points done` },
    auth: { secret: 'SLACK_BOT_TOKEN' },
  });
  if (response.status !== 200 || !response.body.ok) {
    throw new Error(`Slack answered ${response.status}`);
  }
}
```

Click **Reload** in **Settings → Instance → Scripting** (or restart Kanop), and check that the **Files** tab shows
the hook as OK. From then on, when a sprint of `PAY` closes, the event is queued with the change itself and the script runs
a few seconds later (`kanop.scripting.poll-interval`, 2 s by default).

When the script throws an error, the run fails and is tried again later, each time after a longer delay.
After the last retry the job is marked Dead. The **Jobs** tab lists failed and dead jobs, each with a **Retry**
button.

The script never sees the token. It names the secret, Kanop adds the `Authorization: Bearer` header, and if the
value comes back in a response or an error it is replaced by `[secret]`.

## Other events

Any event listed on the [scripting page](/en/integrations/scripting/#event-hooks) works the same way. To react
only to stories that become accepted, filter on the new state:

```json title="config/hooks/defect-to-jira.json"
{
  "name": "defect-to-jira",
  "on": "story.stateChanged",
  "mode": "async",
  "runAs": "jira-bot",
  "filter": { "projectKeys": ["PAY"], "to": ["ACCEPTED"] },
  "script": { "file": "defect-to-jira.mjs" }
}
```

```js title="config/scripts/defect-to-jira.mjs"
export default function (input, kanop) {
  const story = input.story;
  if (story.type !== 'DEFECT') {
    return;
  }
  const response = kanop.http.request({
    method: 'POST',
    url: 'https://jira.example.org/rest/api/2/issue',
    body: { fields: { project: { key: 'PAY' }, issuetype: { name: 'Bug' }, summary: story.name } },
    auth: { secret: 'JIRA_TOKEN' },
  });
  if (response.status !== 201) {
    throw new Error(`Jira answered ${response.status}`);
  }
  kanop.comments.add(input.projectKey, 'STORY', story.id, `Jira issue ${response.body.key}`);
}
```

A script can do only what its `runAs` account can do in the web interface: here `jira-bot` needs a project role
that may comment.
