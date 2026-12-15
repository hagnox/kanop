---
title: Audit log
description: The record of sign-ins, access tokens, account changes and memberships of an instance, for administrators.
---

The audit log records who did what on the accounts and access of an instance. It answers questions such as "who
made this person an administrator" or "where did these failed sign-ins come from". Kanop records the events as they
happen and keeps them for the [retention](#retention) period.

## What is recorded

| Area | Events |
| --- | --- |
| Sign-in | sign-ins with a password or through single sign-on, successful or failed, and sign-outs |
| Access tokens | a personal access token created, with its scopes and lifetime, or revoked; all the tokens of an account revoked by an administrator |
| Accounts | an account created, updated, enabled, disabled or activated; the administrator right given or removed; a password set by an administrator |
| Teams | a member added or their role changed, a member removed, the owner changed |
| Projects | a member added or their roles changed, a member removed, a project [exported](/en/user-guide/projects-and-roles/#export) or imported |
| Scripting | the scripts reloaded |
| [Access](/en/administration/access/) | personal access tokens or the MCP server turned on or off, with the source: the web application, MCP or the configuration |
| [Assistant](/en/administration/assistant/) | its settings changed, the consent to send project content given |
| Audit log | an export, with its format and filters; the retention changed; older events purged, with how many |

Each event holds its time, the actor, the action, the outcome (success or failure), the target with its name at
the time, a short detail and the client address. A change that changes nothing, such as saving an account as
it was, leaves no event.

Branding and the sign-in providers are not in the log: they are set in files on the server, not
through Kanop.

### Failed sign-ins

A failed sign-in keeps the name that was typed, even when no account has it, and the reason in the detail: a
wrong password or a disabled account, or the error of the single sign-on provider. Attempts refused by the
[sign-in throttle](/en/administration/configuration/#sign-in-attempts) are not recorded, so a flood of them
cannot bury the other events. Linking a single sign-on identity to an account is not a sign-in and is not
recorded either.

Passwords, tokens and single sign-on assertions are never recorded. The only free text is the name typed at a
failed sign-in, cut to 100 characters: a password typed in the user name field by mistake ends up there.

### Client address

The client address is the address that connects to Kanop. Behind a reverse proxy, set
`KANOP_FORWARD_HEADERS=native` (see [Deployment](/en/administration/deployment/#behind-a-reverse-proxy)), or
every event shows the address of the proxy.

## Read the log

Administrators open **Settings → Instance → Audit log**. The newest events come first, 20 per page.

![Audit log page: sign-ins, a failed one with its reason, a token created, an account created and a project member added, with their actors and addresses, under the Export button](../../../../assets/screenshots/en/light/audit-log.png)

The filters combine:

- **Actor**: the exact user name of the actor, in any case. A failed sign-in is found by the name that was
  typed.
- **Action** and **Outcome**.
- **From** and **To**: days, both included, in the time zone of `KANOP_REPORTS_TIME_ZONE`, or the server's zone when it is empty (see [Configuration](/en/administration/configuration/#other-settings)).

## Export

**Export**, at the top of the page, downloads every event that matches the filters, not only the page shown, as a
CSV or JSON file named `kanop-audit-<date>`. Both hold the fields of the API below, the newest events first.
Each export is itself recorded in the log.

The CSV file is UTF-8, with a header line and commas. A cell that starts with `=`, `+`, `-`, `@`, a tab or a
line break gets a leading `'`, so a spreadsheet shows it as text and never runs it as a formula: the name typed
at a failed sign-in can come from anyone. A detail such as `-1 day` therefore reads `'-1 day` in the file.

If an export fails partway, the file is cut short, and a JSON file then fails to parse. Download it again
rather than use it.

## Retention

Kanop keeps the events 365 days by default. The **Retention** section at the bottom of the page sets how many
days to keep, from 30 to 3650. At startup and then every hour, Kanop deletes the older events and records how
many it deleted.

:::caution
A shorter retention deletes events for good at the next purge, within the hour: export them first if you need
them.
:::

## API, MCP and command line

Only administrators read the log: `GET /api/v1/admin/audit-events`, the MCP tool `list_audit_events`, or the
[command line](/en/api/cli/):

```bash
kanop audit-event list --actor sofia.almeida --outcome FAILURE --from 2026-11-01
```

The parameters are `from` and `to` (`yyyy-MM-dd`), `actor`, `action`, `outcome`, `page` (from 0) and `size`
(1 to 100, 20 by default). The answer holds one page of events and the total:

```json
{
  "items": [
    {
      "id": 3,
      "occurredAt": "2026-11-20T09:29:00Z",
      "actorId": null,
      "actorName": "sofia.almeida",
      "action": "SIGN_IN",
      "outcome": "FAILURE",
      "targetType": null,
      "targetId": null,
      "targetLabel": null,
      "detail": "password: BAD_CREDENTIALS",
      "ipAddress": "203.0.113.24"
    }
  ],
  "total": 1
}
```

`actorId` is null when the actor has no account, as for a failed sign-in, or when the account was deleted
since; `actorName` keeps the name. The purge has no actor.

The export takes the same filters and `format` (`CSV` or `JSON`). It streams the file as it reads the events,
however many there are:

```bash
curl -H "Authorization: Bearer $KANOP_TOKEN" -o audit.csv \
  "https://kanop.example.org/api/v1/admin/audit-events/export?format=CSV&from=2026-11-01"
```

The MCP tool `export_audit_events` and the command line return the document itself, up to 10000 events. Above
that they answer `EXPORT_TOO_LARGE`: narrow the period or the filters.

```bash
kanop audit-event export --format CSV --from 2026-11-01 > audit.csv
kanop audit-event export --format JSON --from 2026-11-01 --json > audit.json
```

The retention is read and set with `GET` and `PUT /api/v1/admin/audit-settings` (`{"retentionDays": 90}`), the
MCP tools `get_audit_settings` and `update_audit_settings`, or `kanop audit-setting get` and
`kanop audit-setting update --retention-days 90`.

Anyone but an administrator gets 403.
