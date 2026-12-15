---
title: Project roles from an IDM or PAM
description: Membership mappings that turn teams defined in an IDM, a PAM or directory groups into Kanop project memberships.
sidebar:
  label: Roles from an IDM or PAM
---

Many companies already define who belongs to which team, in an IDM, a PAM or directory groups. A membership
mapping reads that definition and keeps the Members tab of each Kanop project in line with it. Mappings are
part of the [scripting extensions](/en/integrations/scripting/), on only when `KANOP_SCRIPTING_DIR` is set.

## When a mapping runs

- `login`: at each single sign-on login, the script gets the user's OIDC claims or SAML attributes and returns
  that user's memberships. Access is right from the first login.
- `schedule:<cron>`: the script queries the IDM or PAM and returns the memberships of every user.

A mapping can have both triggers.

## The script says what should be, Kanop applies it

The script returns the memberships there should be, `{memberships: [{user, projectKey, roles}]}`. Kanop
compares them with the memberships the mapping already manages, then adds, changes or removes what differs.

A scheduled mapping, for an IDM whose groups are named `team-<project key>`:

```json title="config/kanop-scripting.json"
{
  "http": { "allowedHosts": ["idm.example.org"] },
  "secrets": { "IDM_TOKEN": ["idm.example.org"] }
}
```

An IDM on your own network goes under `internalHosts` instead of `allowedHosts`, see
[Scripting extensions](/en/integrations/scripting/).

```json title="config/mappings/idm-teams.json"
{
  "name": "idm-teams",
  "description": "Project teams from the IdM, every 30 minutes",
  "triggers": ["schedule:0 */30 * * * *"],
  "script": { "file": "idm-teams.mjs" }
}
```

```js title="config/scripts/idm-teams.mjs"
export default function (input, kanop) {
  const response = kanop.http.request({
    method: 'GET',
    url: 'https://idm.example.org/api/groups?prefix=team-',
    auth: { secret: 'IDM_TOKEN' },
  });
  if (response.status !== 200) {
    throw new Error(`IdM answered ${response.status}`);
  }
  const memberships = [];
  for (const group of response.body) {
    const projectKey = group.name.replace('team-', '').toUpperCase();
    for (const login of group.members) {
      memberships.push({
        user: { username: login },
        projectKey,
        roles: group.owners.includes(login) ? ['PRODUCT_OWNER'] : ['TEAM_MEMBER'],
      });
    }
  }
  return { memberships };
}
```

The IDM token comes from `KANOP_SCRIPT_SECRET_IDM_TOKEN`. A user is named by `{username}`, by
`{issuer, subject}` for an identity linked to the account, or by `{email}`. An email matches only the address
the identity provider asserted for a linked identity (see
[Membership mappings](/en/integrations/scripting/#membership-mappings)). Users unknown to Kanop are ignored.

A login mapping, for a `groups` claim with values such as `kanop:PAY:TEAM_MEMBER`:

```json title="config/mappings/sso-groups.json"
{
  "name": "sso-groups",
  "triggers": ["login"],
  "script": { "file": "sso-groups.mjs" }
}
```

```js title="config/scripts/sso-groups.mjs"
export default function (input) {
  const memberships = [];
  for (const group of input.claims.groups ?? []) {
    const match = /^kanop:([A-Z0-9]+):([A-Z_+]+)$/.exec(group);
    if (match) {
      memberships.push({ user: { username: input.user.username }, projectKey: match[1], roles: match[2].split('+') });
    }
  }
  return { memberships };
}
```

At login, the script may only return memberships of the user who signs in; entries for anyone else are
ignored. If the script fails or runs longer than 5 seconds, the user still signs in and the memberships stay
as they were.

## Check before applying

In **Settings → Instance → Scripting**, the **Mappings** tab has a **Dry run** button for each scheduled mapping.
It shows what the mapping would add, update, remove, skip, ignore or report as a conflict, and whether the
removal guard below would stop it. **Apply** then runs it for real. An administrator's script does the same
through
`POST /api/v1/admin/scripting/mappings/{name}/dry-run` and `.../run`. With `"dryRun": true` in the mapping
file, its runs are only recorded, never applied.

## Rules

- A mapping changes only the memberships it created. Kanop records for each membership whether it was set by
  hand or by which mapping. A user who already has a membership in the project, set by hand or by another
  mapping, is reported as a conflict and left alone.
- The **Members** tab shows **Managed by** and the mapping name next to these members. Nobody can change their roles or
  remove them by hand, from the web interface, the REST API or the MCP tools. Deleting the mapping file turns
  them into ordinary memberships.
- Each entry must give one of the role sets the Members tab allows. Entries with another role set, for the
  project owner, for a stakeholder of a public project or for an archived project are skipped. Unknown
  projects are ignored. A project always keeps a Product Owner.
- Scrum Master and Team member are team roles: a mapping that gives one in a project gives it in every project
  of that project's team. In the example above, a `TEAM_MEMBER` of `team-pay` also joins the other projects of
  the team that owns PAY. Product Owner and Stakeholder stay on the one project.
- If one entry is invalid, or the script fails, nothing is applied.
- The removal guard stops a run that would remove more than 20 % and more than 5 of the mapping's memberships,
  for example when the IDM sends back an empty list. Change the limits with
  `"maxRemovals": {"percent": 50, "count": 10}`, or turn the guard off with `-1`.
- A mapping script runs without a Kanop identity: it cannot read or change Kanop data, only call allowed hosts
  and return its list. Kanop applies the list itself, which is safe only because mapping files come from the
  configuration folder.

Mappings fill existing projects; they do not create projects, and `createProjects: true` is refused. Without
scripting, the [team set-up recipe](/en/integrations/rest-recipes/#set-up-a-team-from-a-list) does the same
from an external job with a Scrum Master token.
