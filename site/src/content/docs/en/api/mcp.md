---
title: MCP server
description: Connect an MCP client to Kanop with a personal access token or OAuth, and the tools it can call.
---

Kanop serves the Model Context Protocol at `/mcp`, so an MCP client, such as a desktop assistant or a code
editor, can read and change your projects. The transport is stateless streamable HTTP, and every request
carries a bearer token bound to one user. The tools call the same services as the REST API: a client cannot do
through MCP anything the REST API would refuse to that user.

The MCP server is off on a new installation. An administrator turns on **MCP server** in
**Settings → Instance → Access**, and **Personal access tokens** too for clients that connect with a token
(see [Access](/en/administration/access/)). While the server is off, `/mcp` answers 404
`MCP_SERVER_DISABLED` to every client.

## Connect with a personal access token

1. Sign in, then open **Settings → My account → Access tokens** from the user menu.
2. Select **New token** and choose the scope **MCP** (`kanop.mcp`). Add **REST API** only if the same token
   must also call `/api/v1`.
3. Select **Create token**, then copy the token and the **MCP client configuration** shown under it.

The configuration points to your Kanop address followed by `/mcp`. Its exact JSON shape depends on the client:

```json
{
  "mcpServers": {
    "kanop": {
      "type": "http",
      "url": "https://kanop.example.org/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

To check the token before configuring a client, ask the server for its tool list. The answer is a JSON-RPC
result whose `tools` array lists the tools; 401 means the token is invalid, expired or revoked, and 403 that it
lacks the MCP scope.

```bash
curl -s -X POST https://kanop.example.org/mcp \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}'
```

Revoke a token on the same page with **Revoke**. Changing or resetting the user's password revokes it too.

## Connect with OAuth

A client that supports OAuth uses the public client `kanop-mcp`, with the authorization code flow and PKCE.
An unauthenticated call to `/mcp` answers 401 with a `WWW-Authenticate` header that points to the protected
resource metadata, and the discovery documents are served under `/.well-known/`. The administrator adds the
client's callback URL to `KANOP_OAUTH_REDIRECT_URIS`.

The first time, the browser opens the Kanop sign-in page, then the consent page. It names the client and
what it asks for: act in Kanop with your permissions through the MCP server (`kanop.mcp`) and, when asked,
read your name and username (`profile`). **Allow** sends the browser back to the client with an authorization
code; **Cancel** sends it back with the error `access_denied`. Scopes you already allowed are listed
separately, and once every requested scope has been allowed, the page no longer shows.

![Consent page: the kanop-mcp client asks to use the account, with its two scopes, Cancel and Allow](../../../../assets/screenshots/en/light/consent.png)

`/mcp` accepts a bearer token with the MCP audience and the scope `kanop.mcp`; ID tokens are refused. The
client gets no refresh token. When its access token expires, after 15 minutes, it authorizes again, without a
prompt as long as your browser session in Kanop is open and consent was given. A password change or reset,
disabling the account, or a restart of Kanop ends its access at once. See
[Tokens](/en/administration/tokens/#where-each-token-works).

## Tools

The server exposes {{mcp.tools}} tools.

Arguments are ids (`projectId`, `storyId`...). `projectId`, `releaseId`, `sprintId`, `storyId` and `taskId`
also take a reference as a string: `"SHOP"`, `"R2"`, `"S7"` (or `"current"`, `"next"`, `"last"`),
`"SHOP-12"`, `"SHOP-T34"`.

Most update tools are partial: an omitted field keeps its value. `update_project` and `set_member_roles` are
the exceptions and replace the whole value.

A call that breaks a rule returns an error result with the same code as the REST API, for example
`FORBIDDEN` when a stakeholder tries to create a task. A validation error names each invalid field and its
limit, in alphabetical order, for example `VALIDATION_ERROR: estimation: at least 0; name: at most 100
characters`. The result also carries the REST error body as structured content:
`{"code": "VALIDATION_ERROR", "message": "...", "fields": {"name": "at most 100 characters"}}`.

| Group | What it does | Tools |
| --- | --- | --- |
| Projects ({{count}}) | Projects, their members and roles, [invitations](/en/user-guide/projects-and-roles/#invitations) by email, [preferences](/en/user-guide/projects-and-roles/#preferences) (read by members, changed by the Product Owner and the Scrum Master), archive and delete. `create_project` takes a `type` (`SCRUM` or `KANBAN`) and an optional `teamId`; only the team owner or an administrator changes the visibility with `update_project`. `export_project` gives the [export](/en/user-guide/projects-and-roles/#export) of a whole project as a base64 zip (Product Owner and Scrum Master). `import_project` reads such a file as a new project: a dry run gives the preview and the people of the file, then a second call creates the project with a free key. `create_sample_project` creates the [sample project](/en/getting-started/#sample-project) in the user's language. | `list_projects`, `get_project`, `create_project`, `update_project`, `list_members`, `set_member_roles`, `remove_member`, `archive_project`, `unarchive_project`, `delete_project`, `get_project_preferences`, `update_project_preferences`, `list_project_invitations`, `create_project_invitation`, `delete_project_invitation`, `export_project`, `import_project`, `create_sample_project` |
| Teams ({{count}}) | Teams, their Scrum Masters and team members, invitations by email, the team of a project, the owner. | `list_teams`, `get_team`, `get_project_team`, `create_team`, `update_team`, `delete_team`, `set_team_member_role`, `remove_team_member`, `leave_team`, `change_project_team`, `change_team_owner`, `list_team_invitations`, `create_team_invitation`, `delete_team_invitation` |
| Portfolios ({{count}}) | Portfolios grouping up to 20 projects, their key and projects; `list_portfolios` lists every portfolio for administrators. Members (business owners act as Product Owner of the projects, stakeholders read them) and invitations by email. | `list_my_portfolios`, `list_portfolios`, `get_portfolio`, `get_portfolio_alignment`, `get_portfolio_progress`, `check_portfolio_key`, `create_portfolio`, `update_portfolio`, `delete_portfolio`, `list_portfolio_members`, `set_portfolio_member`, `remove_portfolio_member`, `list_portfolio_invitations`, `create_portfolio_invitation`, `delete_portfolio_invitation` |
| Current user ({{count}}) | Your account, preferences and activity feed. `search_users` finds ids among the people who share a team or a project with you, anyone else by exact username (every user for an administrator). The profile photo is PNG or JPEG in base64. The token in use: its [access level and projects](/en/administration/tokens/#access-level-and-projects), and its revocation. | `get_current_user`, `update_profile`, `get_preferences`, `update_preferences`, `set_my_photo`, `delete_my_photo`, `list_my_activities`, `get_my_activity_unread_count`, `mark_my_activities_read`, `search_users`, `get_current_token`, `revoke_current_token` |
| Search ({{count}}) | Stories, tasks, features and documentation pages of every project you can read, found by `KAN-12`, `KAN-T12`, `KAN-F3`, `KAN-D4`, a uid, or words of the name or description (a page's title or body). Results are grouped by type with an excerpt; `projectKey` and `types` filter, `page` reads past the first `limit` items. Same rules as [`GET /api/v1/search`](/en/api/rest/#search). | `search_items` |
| User administration ({{count}}) | User accounts, for administrators. | `get_user`, `list_users`, `create_user`, `update_user`, `set_user_enabled`, `set_user_admin`, `activate_user`, `revoke_user_tokens` |
| Branding ({{count}}) | Product name, brand colour, login message, logos and favicon shown to every user. They are set in the [branding folder](/en/administration/branding/), never through a tool; administrators check what the folder gives and why an item is ignored. | `get_branding`, `check_branding_folder` |
| Programmatic access ({{count}}) | The instance switches of personal access tokens (REST API, command line) and of the MCP server. Administrators read them or turn one off; a switch goes back on only in the web application or the configuration. | `get_programmatic_access`, `disable_programmatic_access` |
| Audit log ({{count}}) | The [audit log](/en/administration/audit-log/) of sign-ins, access tokens, account changes and memberships, filtered and paged. For administrators. | `list_audit_events`, `export_audit_events`, `get_audit_settings`, `update_audit_settings` |
| Assistant ({{count}}) | The model provider of the built-in assistant, for administrators: provider, base URL, model, whether an administrator consented to send project content to the provider, allowed projects, usage cap and counter. The connection test classifies its result (authentication refused, model or path not found, redirect, unreachable...). Only `apiKeyStored` says whether an API key is stored. | `get_assistant_settings`, `update_assistant_settings`, `test_assistant_connection` |
| Apps ({{count}}) | The [apps](/en/user-guide/apps/) of a project and whether each is enabled; the Product Owner or the Scrum Master enables or disables them. Disabling an app keeps its settings. | `list_apps`, `enable_app`, `disable_app` |
| Retrospective ({{count}}) | Boards of the [retrospective app](/en/user-guide/apps/#retrospective-board), one per sprint. The Product Owner or the Scrum Master opens and closes a board; closing adds a summary to the sprint retrospective. Members other than stakeholders add anonymous cards and have three votes each. A card can become a task of the next sprint or a sandbox story. No tool returns who wrote a card or who voted. | `list_retrospectives`, `get_retrospective`, `open_retrospective`, `close_retrospective`, `add_retrospective_card`, `update_retrospective_card`, `delete_retrospective_card`, `vote_retrospective_card`, `unvote_retrospective_card`, `create_retrospective_action` |
| Planning poker ({{count}}) | Votes of the [planning poker app](/en/user-guide/apps/#planning-poker). The Product Owner or the Scrum Master opens a vote on a story, reveals it, starts another round, closes it or sets the agreed estimate; the Scrum Master and the team members play a card. Cards stay hidden until the reveal, except your own (`myCard`). Scrum projects only, and every write needs the app active. | `list_poker_votes`, `get_poker_vote`, `open_poker_vote`, `play_poker_vote_card`, `reveal_poker_vote`, `start_poker_vote_round`, `estimate_poker_vote`, `close_poker_vote` |
| Backlog ({{count}}) | Features, stories and acceptance tests: create, rank, accept, estimate, mark done. | `list_features`, `create_feature`, `update_feature`, `delete_feature`, `get_feature`, `rank_feature`, `mark_feature_done`, `reopen_feature`, `list_stories`, `get_story`, `create_story`, `update_story`, `delete_story`, `accept_story`, `return_story_to_sandbox`, `estimate_story`, `rank_story`, `list_acceptance_tests`, `get_acceptance_test`, `create_acceptance_test`, `update_acceptance_test_state`, `update_acceptance_test`, `rank_acceptance_test`, `delete_acceptance_test` |
| Story conversions ({{count}}) | Copy or split a story, turn it into a feature or an urgent task. | `copy_story`, `split_story`, `turn_story_into_feature`, `turn_story_into_task` |
| Story templates ({{count}}) | Templates holding story defaults and a task list; `apply_story_template` creates the tasks on a story. `create_story` takes a `templateId`, and templates and stories take an optional `color`. | `list_story_templates`, `get_story_template`, `create_story_template`, `update_story_template`, `delete_story_template`, `apply_story_template` |
| Release notes ({{count}}) | Templates of release and sprint notes, in Markdown or HTML: a header, sections that pick the done stories by type and tags, a footer. Every member reads them, the Product Owner and the Scrum Master manage them. The generate tools write the notes of a sprint or a whole release from a template, filling in placeholders such as `{story.ref}` and `{story.name}` escaped for the format. | `list_notes_templates`, `get_notes_template`, `create_notes_template`, `update_notes_template`, `delete_notes_template`, `generate_sprint_notes`, `generate_release_notes` |
| Saved filters ({{count}}) | Backlog filters saved under a name, private to their owner or shared with the project by a Product Owner or Scrum Master. The owner changes and deletes them; so does a Product Owner or Scrum Master for a shared one. | `list_saved_filters`, `get_saved_filter`, `create_saved_filter`, `update_saved_filter`, `delete_saved_filter` |
| Actors ({{count}}) | The people stories are written for. Every member reads them; the Product Owner and the Scrum Master create, rename and delete them; two actors cannot have the same name, ignoring case. `create_story` and `update_story` take `actorIds`, `list_stories` and the saved filter tools take `actorId`. | `list_actors`, `get_actor`, `create_actor`, `update_actor`, `delete_actor` |
| Planning ({{count}}) | Releases and sprints, planning stories into sprints, closing them. | `list_releases`, `create_release`, `get_release`, `update_release`, `delete_release`, `activate_release`, `close_release`, `reopen_release`, `list_sprints`, `create_sprint`, `get_sprint`, `generate_sprints`, `update_sprint`, `delete_sprint`, `activate_sprint`, `close_sprint`, `reopen_sprint`, `plan_story`, `unplan_story`, `autoplan_sprint`, `unplan_sprint_stories`, `autoplan_release`, `unplan_release_stories`, `shift_story_to_next_sprint`, `mark_story_done`, `mark_story_undone` |
| Tasks ({{count}}) | Story tasks and sprint tasks (urgent and recurrent): state, remaining time, responsible, blocked flag. `copy_task` adds a to-do copy in the same story or lane. `turn_task_into_story` replaces a task with a sandbox story that keeps its comments and files. `move_task` moves a task under another open story of the project, in any sprint or none. `list_my_tasks` lists your open tasks across projects, `get_my_daily_tasks` your tasks of the sprint in progress, for a daily meeting. | `list_sprint_tasks`, `list_story_tasks`, `get_task`, `create_task`, `copy_recurrent_tasks`, `copy_task`, `turn_task_into_story`, `move_task`, `list_my_tasks`, `get_my_daily_tasks`, `update_task`, `update_task_state`, `update_task_estimation`, `rank_task`, `set_task_blocked`, `take_task`, `release_task`, `delete_task` |
| Boards ({{count}}) | Columns of the task board and of the Kanban board, and stories on the Kanban board. | `list_board_columns`, `create_board_column`, `update_board_column`, `move_board_column`, `delete_board_column`, `list_kanban_stories`, `move_kanban_story` |
| Tags ({{count}}) | The tag catalogue: global tags (administrators) and project tags (Product Owner, Scrum Master), each with a colour from a fixed palette. The create and update tools of stories, tasks and features take a `tags` list of catalogue names, and `list_stories` filters by `tag`. | `list_tags`, `create_tag`, `update_tag`, `delete_tag`, `get_tag_usage` |
| Reports ({{count}}) | Sprint burndown and burnup, release burnup and velocity, parking lot of the project or a release, velocity of the closed sprints, cumulative flow of the project or a release, Kanban throughput and cycle time. | `get_sprint_report`, `get_release_report`, `get_parking_lot`, `get_project_velocity`, `get_cumulative_flow`, `get_kanban_metrics` |
| Comments and history ({{count}}) | Comments on stories, tasks, features and documentation pages, and the history of stories, tasks and features. | `list_comments`, `add_comment`, `update_comment`, `delete_comment`, `list_history` |
| Attachments ({{count}}) | Files of any type on stories, tasks, features, releases and sprints, exchanged as base64. Readers of the project list and read them; the Product Owner, the Scrum Master and the team members attach and delete them, except in an archived project. | `list_attachments`, `get_attachment`, `add_attachment`, `delete_attachment` |
| Documentation ({{count}}) | The tree of Markdown pages of a project or of a documentation space, each page referenced as `KAN-D4`. See [Documentation tools](#documentation-tools). | `list_doc_pages`, `get_doc_page`, `get_doc_page_outline`, `get_doc_page_section`, `create_doc_page`, `update_doc_page`, `replace_doc_page_fragment`, `add_doc_page_section`, `move_doc_page`, `delete_doc_page` |
| Documentation history ({{count}}) | Versions of a page: every save that changes its title or body is a numbered version. | `list_doc_page_versions`, `get_doc_page_version`, `compare_doc_page_versions`, `restore_doc_page_version` |
| Documentation attachments ({{count}}) | PNG and JPEG images and draw.io diagrams (`.drawio.svg`) attached to a page and shown in its body as `![label](attachment:<id>)`, exchanged as base64. | `list_doc_attachments`, `get_doc_attachment`, `add_doc_attachment`, `replace_doc_attachment`, `delete_doc_attachment` |
| Documentation references ({{count}}) | Item references written in page bodies, and the pages citing an item. | `resolve_doc_references`, `list_item_doc_pages` |
| Documentation spaces ({{count}}) | Spaces of pages that belong to no project, with their own members. | `list_doc_spaces`, `get_doc_space`, `create_doc_space`, `update_doc_space`, `delete_doc_space`, `list_doc_space_members`, `set_doc_space_member`, `remove_doc_space_member` |
| Pages linked to code ({{count}}) | A page linked to a repository of the project and up to 20 paths, flagged for review when a change to them is merged. | `get_doc_page_code_link`, `set_doc_page_code_link`, `delete_doc_page_code_link`, `mark_doc_page_reviewed`, `list_doc_page_reviews` |
| Followers ({{count}}) | Following a story by email. | `list_story_followers`, `follow_story`, `unfollow_story` |
| Forges ({{count}}) | GitHub, GitLab, Gitea, Forgejo and Bitbucket Cloud connections, linked repositories, reference and branch settings, development links with their CI status, story branches, Git tags linked to releases. Forge accounts of members are linked by the member and confirmed by the Product Owner or the Scrum Master. The Product Owner or the Scrum Master lists forge issues and [imports them into the sandbox](/en/user-guide/repositories/#import-issues), and turns the [issue sync](/en/user-guide/repositories/#issue-sync) of a repository on and off (issue sync app). The automatic transition rules belong to the [forge automation app](/en/user-guide/apps/#forge-automation): while it is off, `update_scm_rules` refuses to turn a rule on, but reading the rules and turning them off always work. | `list_repositories`, `link_repository`, `unlink_repository`, `list_scm_connections`, `get_scm_connection`, `update_scm_connection`, `delete_scm_connection`, `list_dev_links`, `get_scm_settings`, `update_scm_settings`, `get_scm_rules`, `update_scm_rules`, `list_git_tags`, `create_story_branches`, `list_my_forge_accounts`, `link_forge_account`, `unlink_forge_account`, `list_forge_accounts`, `confirm_forge_account`, `remove_forge_account`, `list_forge_issues`, `import_forge_issues`, `start_issue_sync`, `stop_issue_sync` |
| Scripting ({{count}}) | Status, runs and jobs of the [scripting extensions](/en/integrations/scripting/), for administrators. | `get_scripting_status`, `reload_scripting`, `list_script_runs`, `list_script_jobs`, `retry_script_job`, `run_script_schedule`, `preview_script_mapping`, `run_script_mapping` |

The user administration and scripting tools, the programmatic access tools, the audit log tools,
`unarchive_project` and `change_team_owner` answer `FORBIDDEN` to anyone but an administrator.

### Limits and errors

- `export_project` and `import_project` handle up to 32 MiB of files; a larger export fails with
  `EXPORT_TOO_LARGE`.
- A profile photo goes through the checks of the web application: `UNSUPPORTED_PHOTO_TYPE`, `INVALID_PHOTO`,
  and `PHOTO_TOO_LARGE` above 2 MiB.
- An attachment fails with `ATTACHMENT_EMPTY` when the file is empty, `ATTACHMENT_TOO_LARGE` above 4 MiB, and
  `ATTACHMENT_QUOTA_EXCEEDED` above 200 files per item or 500 MiB per project, a quota shared with the
  documentation attachments.
- An actor name already used, ignoring case, fails with `ACTOR_NAME_TAKEN`.
- The tools of an app answer `APP_DISABLED` while the app is disabled: every
  retrospective tool, and `update_scm_rules` when it turns a rule on. See
  [Forges and apps](/en/api/forges-and-apps/) for the other app errors.

### Documentation tools

Everyone who reads a project reads its pages. The Product Owner, the Scrum Master and the team members write
them, except in an archived project. In a documentation space, its members read the pages and its writers and
managers write them. The page, history, attachment and reference tools take `spaceId` instead of
`projectId` for the pages of a space.

`update_doc_page` takes the `baseVersion` read with `get_doc_page` and fails with `DOC_PAGE_CONFLICT` when the
page was saved since. To change part of a long page, `get_doc_page_outline` lists its sections and
`get_doc_page_section` reads one by its anchor or heading (`intro` for the text before the first heading).
`replace_doc_page_fragment` replaces one part of the body, such as a section or a diagram, and still applies
after another save as long as that part is unchanged. `add_doc_page_section` adds a section after another one
or at the end, under the same rule. Otherwise both fail with `DOC_PAGE_CONFLICT`. Moving a page under one of
its descendants fails with `DOC_PAGE_CYCLE`.

Readers list, read and compare the versions of a page. `compare_doc_page_versions` gives a unified diff with
long unchanged runs folded, cut after 5,000 lines with a `@@ N more lines not shown @@` line. Writers restore
an old version with `restore_doc_page_version`, which saves it as the next version so the history is kept.
It takes the current `baseVersion` and fails with `DOC_PAGE_CONFLICT` when the page was saved since; an
unknown version gives `DOC_PAGE_NOT_FOUND`.

Attachments follow the access of the pages. Their type is read from the bytes:

| Code | Cause |
| --- | --- |
| `DOC_ATTACHMENT_TYPE` | another type, or a kind that does not match |
| `DOC_ATTACHMENT_INVALID` | a damaged or too costly file |
| `DOC_ATTACHMENT_TOO_LARGE` | above 4 MiB |
| `DOC_QUOTA_EXCEEDED` | above 200 files per page, or 500 MiB per project or space |
| `DOC_DRAWIO_DISABLED` | a diagram while draw.io is turned off |

References are written `KAN-12` (story), `KAN-T12` (task), `KAN-F3` (feature) or `KAN-D4` (page), possibly of
another project, or `ARCH-D1` for a page of a documentation space; references in code blocks and inline code
do not count. `resolve_doc_references` returns only the items you can read, leaving out unknown items and
items of projects or spaces you cannot read, so a space page shows as a link only to the readers of the
space. `list_item_doc_pages` lists the pages citing a story, task or feature among the pages you can read,
space pages included (`spaceId`, `spaceKey`). `get_doc_page` returns the resolved references of the page too.

A documentation space is referenced by its key like a project (`ARCH-D1`). A reader reads and comments the
pages, a writer also writes them, and a manager also renames or deletes the space and chooses its members.
Administrators create spaces and reach every one. A non-member gets `DOC_SPACE_NOT_FOUND`, and the last
manager cannot be removed or downgraded (`DOC_SPACE_LAST_MANAGER`). Comments on a space page go through the
comment tools with `spaceId` and the `targetType` `DOC_PAGE`.

A page linked to code is flagged for review when a pull request (GitHub, Gitea, Forgejo) or merge request
(GitLab) that changes one of its paths is merged into the default branch. It stays to review, with a link to
the request, until someone marks it reviewed. Readers of the project read the links; the Product Owner, the
Scrum Master and the team link, remove and mark reviewed. Setting a link needs the doc-code-links app
(`APP_DISABLED`), and a Bitbucket repository gives `SCM_CHANGED_FILES_UNSUPPORTED`.

### Destructive tools

{{mcp.destructive}} tools carry `destructiveHint: true` in `tools/list`, and their description starts with
"Destructive", so a client can ask before calling them:

| Tool {{destructive}} | What is lost |
| --- | --- |
| `delete_project` | the project with its releases, sprints, features, stories, tasks and history |
| `remove_member` | every role of the user in the project, including the team role, so the user also leaves the other projects of the team |
| `delete_team`, `remove_team_member`, `leave_team` | the team, or a membership in every project of the team |
| `delete_portfolio` | the portfolio; its projects stay |
| `remove_portfolio_member` | the member's role in the portfolio and the rights it gave on its projects |
| `delete_project_invitation`, `delete_team_invitation`, `delete_portfolio_invitation` | a pending invitation: its link stops working |
| `delete_feature`, `delete_story`, `delete_acceptance_test`, `delete_task`, `delete_comment` | the item (a story with its tasks and acceptance tests) |
| `turn_task_into_story` | the task, replaced by a sandbox story that keeps its comments and files |
| `delete_attachment` | the attached file of a story, task, feature, release or sprint |
| `turn_story_into_feature`, `turn_story_into_task` | the story, replaced by a feature or an urgent task |
| `delete_release`, `delete_sprint` | a waiting release or sprint; its stories go back to the backlog |
| `delete_board_column` | the column; its items move to the first column of the same category |
| `delete_story_template` | the template; stories created from it keep their tasks |
| `delete_notes_template` | the notes template; notes already generated are not touched |
| `delete_saved_filter` | the saved filter; the stories it matched do not change |
| `delete_actor` | the actor; its stories stay and lose the link to it |
| `delete_tag` | the tag, removed from every story, task and feature that carries it (`get_tag_usage` gives the count) |
| `delete_retrospective_card` | the card of a retrospective board and its votes |
| `delete_doc_page` | the page and all its subpages, with their versions and attachments |
| `delete_doc_attachment` | the attached file; pages that show it show a missing image |
| `delete_doc_page_code_link` | the code link of a page and its pending reviews; the page is kept |
| `delete_doc_space` | the documentation space with all its pages, their versions, attachments and comments, and its members |
| `remove_doc_space_member` | the user's access to the documentation space and its pages |
| `unlink_repository`, `delete_scm_connection` | the repository or connection and its recorded commits, branches and reviews in Kanop; nothing is deleted on the forge |
| `update_scm_connection` (when the base URL changes) | the API credential and webhook secret of the connection, to enter again in Kanop; webhooks are refused until then |
| `unlink_forge_account`, `remove_forge_account` | the forge account of a member on a connection; links already attributed keep their author |
| `set_user_enabled` (when disabling) | the user's personal access tokens and OAuth authorizations, for good |
| `set_user_admin` (when revoking) | the user's administrator right and browser sessions; the last enabled administrator keeps the right |
| `revoke_user_tokens` | the user's personal access tokens, for good |
| `delete_my_photo` | your profile photo; you are shown with your initials |
| `revoke_current_token` | the token the call is made with (personal access token or OAuth), for good; the other tokens stay valid |
| `run_script_schedule`, `run_script_mapping` | whatever the script or the mapping changes |
| `update_audit_settings` | audit events older than the new retention, at the next hourly purge |
| `disable_programmatic_access` | API and command line access with personal tokens, or the whole MCP server (this connection included), until an administrator turns it on again in the web application |
| `update_assistant_settings` (when the provider, scheme, host or port changes) | the stored API key for a new provider or host, the consent for a new scheme, host or port, to give again |

### Project type

Every tool stays in `tools/list` whatever the project type. A tool that does not apply to the type of the
project answers `PROJECT_TYPE_MISMATCH` and changes nothing.

| Available in | Tools |
| --- | --- |
| Scrum projects only | the tools of the Planning group, `open_retrospective`, `get_sprint_report`, `get_release_report`, `list_sprint_tasks`, `copy_recurrent_tasks`, `get_my_daily_tasks`; `create_task` with a `sprintId`; `update_task_state` with a `columnId`, a `storyId` or a `targetType`. `turn_story_into_task` needs a sprint in progress. |
| Kanban projects only | `list_kanban_stories`, `move_kanban_story`, `get_kanban_metrics` |
| Both | every other tool. In a Kanban project tasks belong to their story, and `update_task_state` moves them between To do, In progress and Done without a sprint. The board column tools edit both boards in both types. |

### No secret through MCP

No tool takes or returns a password, a forge credential, a webhook secret or a personal access token, so
none of them ends up in a conversation. `get_current_user` only says whether a password is set, and
`list_scm_connections` only whether the secrets of a connection are set. These operations have no tool; do
them in the web UI or through the [REST API](/en/api/rest/):

- changing a password, yours or another user's;
- changing your account email: `update_profile` changes the names only and answers `FORBIDDEN` to another
  address, since the change needs the current password in the browser;
- creating a forge connection, and setting or replacing its API token and webhook secret.
  `update_scm_connection` only changes the name and the base URL. A new base URL deletes both secrets and
  sets `secretsCleared`, which is why the tool is marked destructive;
- setting or replacing the API key of the assistant's model provider, and consenting to send project content
  to that provider. `update_assistant_settings` has neither a key nor a consent parameter and refuses to enable
  the assistant without a consent; `get_assistant_settings` only says whether a key is stored;
- creating and revoking personal access tokens. `revoke_user_tokens` lets an administrator revoke all the
  tokens of a user and returns nothing; `revoke_current_token` only revokes the token of the call, which is
  how `kanop logout` ends its token.

### Not available through MCP

A few REST endpoints have no tool on purpose, besides the secrets above:

- listing your personal access tokens and single sign-on identities, and linking or unlinking an identity:
  these only work in a browser session, and linking is a redirect to the identity provider;
- the OAuth consent screen and the sign-in flows (registration, email verification, password reset): they
  happen in the browser before the client has a token, and a client cannot grant itself access;
- forge webhooks, SCIM provisioning and the script endpoints under `/api/v1/ext/`: forges, identity providers
  and external systems call them with their own credentials;
- the live event stream (`/api/v1/events`), which pushes changes to open browser pages; a client reads the
  current state with the tools;
- the conversations of the built-in assistant, which is itself a front end to a language model working
  through these tools; administrators configure it with the assistant tools;
- turning personal tokens or the MCP server back on: the MCP server cannot answer while it is off, so a
  switch goes back on only in the web application or the configuration;
- other users' photos and the branding images, which the browser displays; the tools return their URLs
  (`photoUrl`, `get_branding`, `check_branding_folder`).

The [command line client](/en/api/cli/) exposes the same tools as `kanop` commands.
