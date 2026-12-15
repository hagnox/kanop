---
title: Command line client
description: The kanop command drives a Kanop server from a terminal or a script, through the MCP endpoint and a personal access token.
---

Use `kanop` to read and update projects from a terminal or script. The client gets its commands and flags
from the [MCP server](/en/api/mcp/) at `/mcp`. Each command runs with the token owner's permissions.

Install Node.js 24 or later. On a new instance, ask an administrator to enable both settings in
**Settings → Instance → Access**. If login fails, use the error code to identify the
[setting](/en/administration/access/) to check.

| Error | Setting to enable |
| --- | --- |
| `PERSONAL_TOKENS_DISABLED` | Personal access tokens |
| `MCP_SERVER_DISABLED` | MCP server |

## Install

The archive of each [release](/en/getting-started/#release-files) holds the client as an npm package,
`cli/kanop-cli-0.17.0.tgz`; it is not on the npm registry. Install it globally from the unpacked archive to put
`kanop` on the PATH:

```bash
npm install -g ./cli/kanop-cli-0.17.0.tgz
kanop version
```

Since the commands come from the server, a client of an older release still gets the tools of a newer server.

## Log in

With an account that has a password, the client signs in and creates its token itself:

```bash
kanop login --url https://kanop.example.org --username alice --password-stdin < password.txt
kanop whoami
```

It signs in like the browser, creates a [personal access token](/en/administration/tokens/) with the
`kanop.mcp` and `kanop.api` scopes, then signs out. The token is named `kanop-cli <profile> <date>` and gets
the server's default expiry, 30 days unless configured otherwise; `--token-name` and `--expires-in-days`
change them. The password is never stored.

An account that only signs in through SSO has no password. Create a token in the browser, under
**Settings → My account → Access tokens**, and log in with it:

```bash
kanop login --url https://kanop.example.org --token-stdin < token.txt
```

The token needs the `kanop.mcp` scope, and `kanop.api` too for `kanop user set-password`.

Passwords and tokens are read from stdin only, so they stay out of the shell history. The token is checked
against the server, then stored in `config.json` under `%APPDATA%\kanop` on Windows, and under
`$XDG_CONFIG_HOME/kanop` or `~/.config/kanop` elsewhere. On Linux and macOS the file has mode 0600; on Windows
it relies on the permissions of the profile directory. The client never prints the token.

The file is written to a temporary file in the same directory, then renamed over the old one. If it cannot be
read or is not valid, every command stops with `CONFIG_ERROR` and leaves the file as it is: fix or remove it.

`kanop logout` revokes the stored token on the server, forgets the login, and deletes the file once no login
is left. Logging in again under the same profile revokes the previous token once the new one is stored. If
the server cannot be reached, the login is forgotten anyway and a warning asks you to revoke the token
yourself, under **Settings → My account → Access tokens** (see [Tokens](/en/administration/tokens/)).

### Server address

Plain http is only accepted for `localhost`, `127.0.0.0/8` and `[::1]`. Any other `http://` address stops
the command with `PLAIN_HTTP` before a token or a password is sent. Set `KANOP_INSECURE_HTTP=1` to allow it
on a network you trust; login and `user set-password` still print a warning. Redirects are not followed: a
server that answers 301, 302, 303, 307 or 308 gives `REDIRECT_REFUSED` with the address it points to, which
you then pass with `--url`.

`KANOP_URL` and `KANOP_TOKEN` override the config file, which suits CI jobs, and `--url` overrides the
address for one command. A stored token is only sent to the address it was logged in to (same scheme, host,
port and path). With another `--url` or `KANOP_URL`, the command stops with `URL_MISMATCH` before sending
anything: log in to that server under another profile, or pass its token in `KANOP_TOKEN`.
`KANOP_CONFIG_DIR` and `KANOP_CACHE_DIR` move the config and cache directories.

## Profiles

One config file holds one login per user, each under a profile name. Without `--profile` the client uses the
profile `default`.

```bash
kanop login --url https://kanop.example.org --username alice --password-stdin --profile po < alice.txt
kanop login --url https://kanop.example.org --username bob --password-stdin --profile dev < bob.txt
kanop use PAY --profile po
kanop use PAY --profile dev
kanop story accept 41 --profile po
kanop task take 88 --profile dev
kanop profiles
```

```text
profile	url	project
default *	https://kanop.example.org	PAY
dev	https://kanop.example.org	PAY
po	https://kanop.example.org	PAY
```

`*` marks the active profile. `--profile` can go anywhere on the command line, and `KANOP_PROFILE` sets it for
a whole shell. `kanop whoami` prints the profile name and the limits of its token (see
[Output and errors](#output-and-errors)), and `kanop logout --profile dev` forgets only that login. Each
profile keeps its own default project. A name has 1 to 32 letters, digits, `_` or `-`, and starts with a
letter or a digit. `KANOP_URL` and `KANOP_TOKEN` still win over any profile.

## Project

`--project` takes a numeric id or a project key such as `PAY`. Set a default to drop it from every command:

```bash
kanop use PAY        # stored in the config file
kanop use            # shows the default project
kanop use --clear
```

`KANOP_PROJECT` overrides the stored default, and `--project` overrides both.

The pages of a documentation space belong to no project. The documentation commands take `--space` with the
space id or key instead, and the default project is then left out:

```bash
kanop doc-space list
kanop doc-page list --space ARCH
kanop doc-page get --space ARCH --page 12
kanop doc-page-version compare --space ARCH --page 12 --from 1 --to 3
kanop comment add --space ARCH --target-type doc_page --target 12 --body "Still true?"
kanop doc-space-member set --space ARCH --user 7 --role writer
```

## Commands

```bash
kanop help                  # all commands with a one-line description
kanop tools                 # raw tool names
kanop schema story create   # flags of one command (or: kanop story create --help)
kanop story --help          # the verbs of one group
kanop help --compact        # conventions and one line per command with its flags
```

A command name comes from its tool name: `create_story` is `kanop story create`, `update_task_state` is
`kanop task update-state`. Objects of two words keep both: `create_story_template` is
`kanop story-template create`, `create_story_branches` is `kanop story-branch create`,
`get_scripting_status` is `kanop scripting get-status`. `board-column`, `kanban-story`, `scm-connection`,
`scm-setting`, `recurrent-task` and `my-activity` follow the same pattern. Any tool can also be called by
name: `kanop call create_story --projectId 3 ...`.

When several tools list the same thing, an id flag picks the tool: `list_sprint_tasks` is
`kanop task list --sprint 12`, `list_story_tasks` is `kanop task list --story 40`, and `get_project_team` is
`kanop team get --project PAY`. `report get --sprint|--release` and `follower list --story` work the same way.

### Ids and references

Id flags also take the references shown in the app and in the tables: `--project PAY`, `--story PAY-41`,
`--task PAY-T88`, `--sprint S7` (or `current`, `next`, `last`), `--release R2`. A number is still an id. The
server resolves a reference inside the project of the command and names it when it does not exist
(`STORY_NOT_FOUND: No story PAY-99`). Tables put the `ref` column right after the id.

A bare id or reference stands for the id flag of the command: `kanop story get PAY-7` is
`kanop story get --story PAY-7`. With two ids, it fills the one not given as a flag:
`kanop story plan PAY-41 --sprint S12`.

### Flags

Flags go after the command: `kanop task update --project PAY --task 12`. A flag written before the group,
as in `kanop --project PAY task update ...`, is refused with exit code 2, because the client only knows
whether a flag takes a value once it knows the command. `--help` or `--version` alone, and `--profile`, are
the exceptions.

Flags come from the tool parameters. Enum values are case-insensitive, booleans are `--flag` or `--no-flag`,
lists are `a,b` or a repeated flag, and dates are `yyyy-mm-dd`.

A text value of `@file` reads a file relative to the current directory, `-` reads stdin, and `@@x` passes the
literal `@x`. Absolute paths and paths that leave the current directory need `KANOP_ALLOW_FILE_READ=1` in the
environment. There is no flag for it, since text copied from a story could add the flag itself. Files over
1 MB and secret-looking files are never read: `.env*`, `.npmrc`, `.netrc`, `.git-credentials`,
`.docker/config.json`, anything under `.git/`, `.ssh/`, `.aws/`, `.gnupg/` or `.kube/`, `id_*` keys,
`*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.kdbx`.

A parameter that takes a file as base64, such as a photo, a documentation attachment or a project export to
import, accepts `@base64:file`. It reads the file as bytes and sends them as base64, under the same path
rules, up to 32 MB. The server still applies its own limit for each kind of file, such as 4 MB for an
attachment.

The tool list is cached for one hour. `--refresh` reloads it, and `KANOP_CACHE_TTL` sets the duration in
seconds.

A server tool whose command would hide a built-in command, such as `login`, gets no command of its own: run it
with `kanop call <tool>`. Set `KANOP_DEBUG=1` to have the client name each tool it skips that way, on stderr.

### Examples

```bash
kanop project list
kanop use PAY
kanop item search --query "reset password"   # stories, tasks, features and pages of your projects
kanop item search --query keycloak --project-key PAY --types DOC_PAGE --page 1   # one project, pages only, items 6 to 10
kanop story create --name "Reset password" --type user_story --description @reset.md
kanop story list --bucket backlog --fields id,uid,name,effort
kanop story estimate --story PAY-41 --effort 5
kanop story plan --story PAY-41 --sprint next
kanop task list --sprint current
kanop my-photo set --content @base64:avatar.jpg   # your profile photo, PNG or JPEG
kanop acceptance-test list --story 41
kanop acceptance-test get --story 41 --acceptance-test 7
kanop task create --story 41 --name "Mail template" --estimation 2
kanop task update-state --task 88 --state in_progress
kanop task move --task 88 --story PAY-42          # under another story of the project
git log -1 --format=%B | kanop comment add --target-type story --target 41 --body -
kanop story-template list
kanop story-template apply 41 --template 2
kanop saved-filter create --name "Defects" --story-type DEFECT
kanop story-branch create 41
```

With the planning poker app active, a vote runs from the terminal too (`poker-vote list`, `get`, `open`,
`play-card`, `reveal`, `start-round`, `estimate`, `close`):

```bash
kanop poker-vote open --project PAY --story 42
kanop poker-vote play-card --project PAY --vote 7 --card 5
kanop poker-vote reveal --project PAY --vote 7
kanop poker-vote estimate --project PAY --vote 7 --effort 5
```

## Project type and teams

`project create` and `project update` take `--type scrum|kanban`; a new project without it is Scrum.
`project create --team 5` puts the project in an existing team you own. Without `--team`, a new team named
after the project is created, with you as owner and Scrum Master.

```bash
kanop project create --pkey OPS --name Operations --start-date 2026-11-16 --type kanban
kanop use OPS
kanop story create --name "Renew certificates" --type technical
kanop story accept 1
kanop board-column list --board kanban
kanop kanban-story move 1 --column 14
```

The commands are the same for every project, since they come from the tool list. A command that does not fit
the type of the project fails with exit code 1 and changes nothing:

```text
$ kanop sprint list --project OPS
PROJECT_TYPE_MISMATCH: This operation requires a SCRUM project
```

| Works in | Commands |
| --- | --- |
| Scrum projects only | `release ...`, `sprint ...`, `story plan`, `unplan`, `shift-to-next-sprint`, `mark-done`, `mark-undone`, `task list --sprint`, `task create --sprint`, `recurrent-task copy`, `report get`, and `task update-state` with `--column`, `--story` or `--target-type`. `story turn-into-task` needs a sprint in progress. |
| Kanban projects only | `kanban-story list`, `kanban-story move`, `kanban-metric get` |
| Both | everything else. In a Kanban project, `task update-state 88 --state done` moves a story task without a sprint. |

The [MCP server](/en/api/mcp/#project-type) page gives the same list by tool name.

Teams have their own commands: `team list`, `team create`, `team set-member-role --team 5 --user 12 --role
scrum_master`, `team leave`, `project change-team --team 6`. `member set-roles` writes Scrum Master and Team
member on the project's team, so they apply to every project of the team. See
[Projects, teams and roles](/en/user-guide/projects-and-roles/).

## Administration

Administrators set the password of an account, for example one created without a password:

```bash
kanop user set-password --user alice --password-stdin < password.txt
```

`--user` takes a user name or a numeric id, and the token needs the `kanop.api` scope. The user's access
tokens, browser sessions and OAuth access end. Setting your own password also revokes the token the client
uses, so log in again afterwards. Other users get `FORBIDDEN: Access denied`. Passwords never go through the
MCP tools.

Administrators also give or remove the administrator right of an account. The last enabled administrator
keeps the right (`LAST_ADMINISTRATOR`). See [Administrators](/en/administration/users/#administrators).

```bash
kanop user set-admin --user 12 --admin
kanop user set-admin --user 12 --no-admin
```

Administrators read the [audit log](/en/administration/audit-log/). Anyone reads the
[branding](/en/administration/branding/) of the instance, which is set in the branding folder on the server, not
from the command line. Everyone who reads a project lists its apps, and its Product Owner or Scrum Master enables
them.

```bash
kanop audit-event list --outcome FAILURE --from 2026-11-01
kanop branding get
kanop app list --project PAY
kanop app enable --project PAY --app forge-automation
```

## Output and errors

Lists print as tab-separated values with a header line, aligned on a terminal. Only short columns are shown by
default: `--fields id,name,creator.username` picks columns, `--json` prints the full result, and `-q` prints
ids only.

`--save <file>` writes the file a command returns (its base64 `content`) to a new file and prints the rest of
the result: `kanop project export --project PAY --save PAY.zip`,
`kanop attachment get --project PAY --attachment 12 --save spec.pdf`. The file must be below the current
directory and must not exist yet.

Control characters in what the server sends, such as names, descriptions and error texts, are printed escaped,
so a story name cannot move the cursor, change the terminal title or write to the clipboard. `--json` output
stays valid JSON with the same values.

Errors are one line on stderr, `CODE: message`, for example `FORBIDDEN: Access denied`. A validation error
names the field and its limit, for example `VALIDATION_ERROR: name: at most 100 characters`.

A [token](/en/administration/tokens/#access-level-and-projects) can be read-only or limited to some projects.
`kanop whoami` shows it:

```text
level	read only
projects	PAY, OLD (archived)
```

When one of these limits causes a refusal, the error says so. A write with a read-only token ends with `(this token only
reads; create a read and write token in Settings > My account > Access tokens and log in with it)`. A project outside a
limited token answers `PROJECT_NOT_FOUND`, like a project that does not exist, followed by `(this token only
reaches PAY, OLD (archived); kanop whoami shows its limits)`.

| Exit code | Meaning |
| --- | --- |
| 0 | success |
| 1 | the tool returned an error, or the server refused the request (`HTTP_404`...) |
| 2 | usage error: unknown command or flag, a flag before the command, a missing command or verb, missing or invalid value, `HTTP_400`, `CONFIG_ERROR` |
| 3 | authentication: not logged in, token rejected, missing scope, refused sign-in (`BAD_CREDENTIALS`, `ACCOUNT_DISABLED`, `RATE_LIMITED`), not an administrator, `URL_MISMATCH`, `PLAIN_HTTP` |
| 4 | network: server unreachable, timeout (30 s), HTTP 5xx, `REDIRECT_REFUSED` |
