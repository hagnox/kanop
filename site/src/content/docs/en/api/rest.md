---
title: REST API
description: Call the Kanop REST API with a personal access token.
---

Scripts call the same API as the web UI, under `/api/v1`, in JSON. Each call runs with the permissions of the
authenticated user: a script can do what its user can do in the UI, and nothing more.

Paths on this page are relative to the Kanop address. On an instance served under a sub-path
(`KANOP_BASE_PATH=/kanop`), the API is at `https://example.org/kanop/api/v1`. Addresses returned in answers,
such as `photoUrl`, a branding `url` or a provider's `loginUrl`, are relative to the Kanop address too.

## Authenticate with a personal access token

Personal access tokens are off on a new installation. An administrator turns them on in
**Settings → Instance → Access** (see [Access](/en/administration/access/)); while they are off, every call
with a personal token answers 403 `PERSONAL_TOKENS_DISABLED`.

1. Sign in, then open **Settings → My account → Access tokens** from the user menu.
2. Select **New token**, give it a name and an expiry, and select the scope **REST API** (`kanop.api`).
   **Access** and **Projects** can narrow it further, see
   [Access level and projects](/en/administration/tokens/#access-level-and-projects).
3. Select **Create token** and copy the token. It is shown only once.

In Bash, replace `https://kanop.example.org` with your instance URL. Paste the token at the prompt
and press Enter. Bash hides the input.

```bash
read -rsp 'Kanop token: ' TOKEN
printf '\n'
curl -sS -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/projects
```

The response is a JSON array of accessible projects. Use the project's `id` in subsequent requests.
In this example, project `SHOP` has ID `3`.

```json
[
  { "id": 3, "pkey": "SHOP", "name": "Web shop", "privateProject": true, "archived": false,
    "myRoles": ["SCRUM_MASTER"] }
]
```

The API only accepts a bearer token issued for it: the token must carry the scope `kanop.api` and a Kanop
audience. That means a personal access token with the REST API scope, or an OAuth access token granted
`kanop.api`. Any other token gets 401, including ID tokens and tokens limited to `kanop.mcp`. See
[Tokens](/en/administration/tokens/#where-each-token-works).

A call with a bearer token needs no CSRF token and opens no session.

A read-only token gets 403 `TOKEN_READ_ONLY` on every call that writes. A token limited to some projects gets
404 `PROJECT_NOT_FOUND` for the other projects, as if they did not exist, and 403 `FORBIDDEN` when it tries to
create a project or a team.

### What a token cannot change

A token cannot touch what gives access to the account: the tokens themselves
(`/api/v1/me/tokens`), the account email (`PUT /api/v1/me` with another email) and linked identities
(`/api/v1/me/identities/link/{provider}`, `DELETE /api/v1/me/identities/{id}`). With a bearer token these
answer 403 `FORBIDDEN`; they only work in a browser session.

In a browser session, an email change also needs `currentPassword`. The `email` does not change yet:
`pendingEmail` holds the new address until someone follows the link mailed to it. That link calls
`POST /api/v1/auth/email-change/confirm` with `{token}`, a public endpoint that answers 204, 400
`INVALID_VERIFICATION_TOKEN`, or 409 `EMAIL_TAKEN` when another account took the address in the meantime.
`POST /api/v1/me/email-change/resend` sends the link again (202; 429 `RATE_LIMITED` after three links in an
hour; 404 without a pending change) and `DELETE /api/v1/me/email-change` cancels it (204). Both need a browser
session too.

## Ids and references

Wherever a path takes the id of a project, release, sprint, story or task, it also takes its reference:
`/api/v1/projects/SHOP/sprints/S7`, `/releases/R2`, `/stories/SHOP-12`, `/tasks/SHOP-T34`. A sprint can also
be `current` (in progress), `next` (the first one still to come) or `last` (the last one closed). A bare
number is always an id.

An unknown reference, or one in a project you cannot read, gives the item's not-found code
(`PROJECT_NOT_FOUND`, `SPRINT_NOT_FOUND`...) with the reference in the message.

## Resources

Paths in the table are relative to `/api/v1/projects/{projectId}`, except those that start with `/api/v1`.

| Resource | Endpoints |
| --- | --- |
| Projects | `GET /api/v1/projects?scope=mine\|public`, `POST /api/v1/projects` (`type` `SCRUM`\|`KANBAN`, optional `teamId`); `POST /api/v1/projects/sample` (the [sample project](/en/getting-started/#sample-project), no body); `GET`, `PUT`, `DELETE /api/v1/projects/{id}`; `POST /api/v1/projects/{id}/archive`, `/unarchive`. Only the team owner or an administrator changes `privateProject`; another Scrum Master gets 403 `FORBIDDEN` |
| Project preferences | `GET`, `PUT /preferences`. Partial: omitted fields keep their value, and `timeZone` `""` goes back to the server's. Members read them, the Product Owner and the Scrum Master change them. Starting an urgent task over the limit answers 409 `URGENT_TASK_LIMIT` |
| Members | `GET /members`, `PUT /members/{userId}` with `{"roles": [...]}`, `DELETE /members/{userId}` |
| Invitations | `GET`, `POST /invitations`, `DELETE /invitations/{invitationId}`; the same under `/api/v1/teams/{id}/invitations`. See [Invitations](#invitations) |
| Teams | `GET`, `POST /api/v1/teams`; `GET`, `PUT`, `DELETE /api/v1/teams/{id}`; `PUT`, `DELETE /api/v1/teams/{id}/members/{userId}` (`{"role": "SCRUM_MASTER"}`); `PUT /api/v1/teams/{id}/owner` (`{"userId": 7}`); `GET`, `PUT /team` (`{"teamId": 5}`) |
| Portfolios | `GET /api/v1/portfolios` (the caller's, `?query=` on the name), `POST /api/v1/portfolios`; `GET`, `PUT`, `DELETE /api/v1/portfolios/{id}`; `GET /api/v1/portfolios/{id}/alignment`, `/progress`; `GET /api/v1/portfolios/key-availability?key=PF&portfolioId=3` gives `{key, valid, available}`; `GET /api/v1/admin/portfolios?query=&page=&size=` for administrators; `GET /{id}/members`, `PUT`, `DELETE /{id}/members/{userId}`; `GET`, `POST /{id}/invitations`, `DELETE /{id}/invitations/{invitationId}`. See [Portfolios](#portfolios) |
| Story templates | `GET`, `POST /story-templates`; `GET`, `PUT`, `DELETE /story-templates/{id}`; `POST /stories/{storyId}/apply-template` with `{"templateId": 4}` answers the tasks created and the names skipped (`{"created": [...], "skipped": ["Fix"]}`); `POST /stories` also takes a `templateId` |
| Release notes | `GET`, `POST /notes-templates`; `GET`, `PUT`, `DELETE /notes-templates/{id}`; `GET /sprints/{sprintId}/notes?templateId=4` and `GET /releases/{releaseId}/notes?templateId=4` give `{templateId, format, fileName, text}` |
| Saved filters | `GET`, `POST /saved-filters`; `GET`, `PUT`, `DELETE /saved-filters/{id}` with `{"name": "Defects", "shared": false, "storyType": "DEFECT"}` |
| Forges | `GET`, `POST /scm/connections`; `GET`, `PUT`, `DELETE /scm/connections/{id}`; `GET`, `POST /scm/repositories`; `DELETE /scm/repositories/{id}`; `GET`, `PUT /scm/settings`; `GET`, `PUT /scm/rules`; `GET /scm/release-tags`; `GET /scm/repositories/{id}/issues`, `POST /scm/repositories/{id}/issues/import`; `GET /scm/stories/{id}/dev-links`, `/scm/tasks/{id}/dev-links`; `POST /stories/{id}/scm/branches` |
| Features | `GET`, `POST /features`; `GET`, `PUT`, `DELETE /features/{id}`; `PUT /features/{id}/rank`; `POST /features/{id}/done`, `/reopen` |
| Stories | `GET /stories?bucket=SANDBOX\|BACKLOG&sprintId=&featureId=&state=&tag=&actorId=`, `POST /stories`, `GET`, `PUT`, `DELETE /stories/{id}` |
| Story actions | `POST /stories/{id}/accept`, `/return-to-sandbox`, `/plan`, `/unplan`, `/done`, `/undone`; `PUT /stories/{id}/estimate`, `/rank` |
| Story conversions | `POST /stories/{id}/copy`, `/turn-into-feature`, `/turn-into-task`, `/shift-to-next`; `POST /stories/{id}/split` with `{"names": ["...", "..."]}` (2 to 10) |
| Acceptance tests | `GET`, `POST /stories/{storyId}/acceptance-tests`; `GET`, `PUT`, `DELETE .../{id}`; `PUT .../{id}/state`, `.../{id}/rank` |
| Releases | `GET`, `POST /releases`; `GET`, `PUT`, `DELETE /releases/{id}`; `POST /releases/{id}/activate`, `/close`, `/reopen`, `/auto-plan` (`{plannedVelocity}`), `/unplan-all` |
| Sprints | `GET /sprints?state=WAIT\|IN_PROGRESS\|DONE`; `GET`, `POST /releases/{releaseId}/sprints`; `POST /releases/{releaseId}/sprints/generate`; `GET`, `PUT`, `DELETE /sprints/{id}`; `POST /sprints/{id}/activate`, `/close`, `/reopen`, `/auto-plan` (`{plannedVelocity}`), `/unplan-all` |
| Tasks | `GET`, `POST /sprints/{sprintId}/tasks`; `POST /sprints/{sprintId}/tasks/copy-recurrent`; `GET`, `POST /stories/{storyId}/tasks`; `GET`, `PUT`, `DELETE /tasks/{id}`; `PUT /tasks/{id}/state`, `/estimation`, `/rank`, `/blocked`; `POST /tasks/{id}/take`, `/release`, `/copy`, `/turn-into-story`; `PUT /tasks/{id}/story` with `{"storyId": 42}` moves it under another open story; `GET /daily-tasks?days=1` (your tasks of the running sprint, and those you finished in the last 1 to 30 days) |
| Tags | `GET /tags?term=&includeArchived=false`, `GET /tags/{id}`; `POST /tags`, `PUT`, `DELETE /tags/{id}` with `{"name": "payments", "color": "#0a7d4f", "description": "...", "archived": false}` and `GET /tags/{id}/usage`, which counts `stories`, `tasks` and `features` (Product Owner, Scrum Master). The list holds the project and global tags, archived ones only with `includeArchived=true`; the MCP tag tools without a project act on the global tags, for an administrator |
| Actors | `GET`, `POST /actors`; `GET`, `PUT`, `DELETE /actors/{id}` with `{"name": "Buyer"}` (writes: Product Owner, Scrum Master). The list gives each actor's `storyCount`. A story carries `actorIds`: a story update with the list replaces its actors, without it keeps them |
| Retrospectives | `GET /retrospectives?sprintId=`, `GET /retrospectives/{id}` (members); `POST /retrospectives` with `{"sprintId": 7, "template": "KEEP_IMPROVE_IDEAS"}` or `START_STOP_CONTINUE`, `POST /retrospectives/{id}/close`, `POST .../cards/{cardId}/action` with `{"kind": "TASK", "taskType": "URGENT", "name": "..."}` or `"kind": "STORY"` (Product Owner, Scrum Master); `POST .../{id}/cards` with `{"column": "keep", "text": "..."}`, `PUT`, `DELETE .../cards/{cardId}`, `POST`, `DELETE .../cards/{cardId}/vote` (team). See [Retrospective board](/en/user-guide/apps/#retrospective-board) |
| Export and import | `GET /export` (zip of the project, Product Owner, Scrum Master); `POST /api/v1/project-imports` with the file as the raw body gives the preview and its `importId` (its `errors` and `warnings` are `{"code", "params", "text"}`, `text` in English), `POST /api/v1/project-imports/{importId}` with `{"pkey": "SHOP", "name": "Shop", "teamId": null, "users": [{"fileUserId": 3, "userId": 7}]}` creates the project, `DELETE` drops the file. See [Export](/en/user-guide/projects-and-roles/#export) |
| Board columns | `GET`, `POST /board-columns?board=SCRUM\|KANBAN` with `{"name": "Test", "category": "IN_PROGRESS", "wipLimit": 3}`; `PUT`, `DELETE /board-columns/{columnId}`; `PUT /board-columns/{columnId}/position` with `{"rank": 2}` |
| Kanban | `GET /kanban/stories`; `PUT /kanban/stories/{storyId}` with `{"columnId": 12, "rank": 1}` |
| History | `GET /stories/{id}/activities`, `/tasks/{id}/activities`, `/features/{id}/activities` |
| Reports | `GET /sprints/{id}/report`, `GET /releases/{id}/report`, `GET /parking-lot`, `GET /releases/{id}/parking-lot`, `GET /velocity`, `GET /cumulative-flow`, `GET /releases/{id}/cumulative-flow`, `GET /kanban/metrics?from=&to=` (Kanban projects) |
| Comments | `GET`, `POST /stories/{id}/comments`, `/tasks/{id}/comments`, `/features/{id}/comments`, `/doc-pages/{id}/comments` with `{"body": "..."}`; `PUT`, `DELETE /comments/{id}` |
| Attachments | `GET`, `POST /stories/{id}/attachments`, `/tasks/{id}/attachments`, `/features/{id}/attachments`, `/releases/{id}/attachments`, `/sprints/{id}/attachments`; `GET /attachments/{id}/content`; `DELETE /attachments/{id}`. See [Attachments](#attachments) |
| Followers | `GET /stories/{id}/followers`; `PUT`, `DELETE /stories/{id}/follow` |
| Documentation | `/docs/pages`, `/docs/attachments`, `/docs/references`, `/docs/reviews`, and `/api/v1/doc-spaces` for the spaces. See [Documentation pages](#documentation-pages) |
| Users | `GET /api/v1/users?query=dur`, `GET /api/v1/users/{id}/photo`. See [Users](#users) |
| Your account | `GET`, `PUT /api/v1/me` (`email`, `firstName`, `lastName`, and `currentPassword` to change the email); `POST /api/v1/me/email-change/resend` sends the confirmation link of a pending email change again (202), `DELETE /api/v1/me/email-change` cancels it (204); `PUT /api/v1/me/password` with `{"currentPassword": ..., "newPassword": ...}`; `PUT /api/v1/me/photo` (multipart `file`), `DELETE /api/v1/me/photo`; `GET /api/v1/me/tasks` (your tasks, by project); `GET /api/v1/me/activities`, `/activities/unread-count`, `POST /api/v1/me/activities/read` (the notification bell); `GET /api/v1/me/identities` (linked single sign-on identities) |
| Your preferences | `GET`, `PUT /api/v1/me/preferences` with `{"emailNotifications": true, "language": "en"}` |
| Your tokens | `GET /api/v1/me/tokens/current` (the token of the call), `GET /api/v1/me/tokens/access` (whether tokens and MCP are on). Listing, creating and revoking tokens under `/api/v1/me/tokens` take a browser session, see [What a token cannot change](#what-a-token-cannot-change) |
| Your forge accounts | `GET /api/v1/me/forge-accounts`; `PUT /api/v1/me/forge-accounts/{connectionId}` with `{"login": "ann"}`, `DELETE` to unlink |
| Sign-in pages | No authentication: `GET /api/v1/auth/config`; `POST /api/v1/auth/register`, `/registration/confirm` (`{token}`), `/registration/resend` (`{email}`), `/password-reset/request` (`{email}`), `/password-reset/confirm` (`{token, newPassword}`), `/invitation`, `/email-change/confirm`. A request for a link answers 202 whatever the address |
| Assistant | `GET /api/v1/assistant/status?projectId=`; `GET /api/v1/assistant/conversations`, `GET`, `DELETE .../{id}`; `POST /api/v1/assistant/conversations` and `POST .../{id}/messages` with `{"content": "...", "projectId": 3, "sprintId": null}` (up to 4000 characters), `POST .../{id}/confirmations/{messageId}/confirm` or `/cancel`. These four answer with server-sent events. See [Assistant](/en/user-guide/assistant/) |
| Branding | `GET /api/v1/branding`, `GET /api/v1/branding/assets/{kind}`; administrators: `GET /api/v1/admin/branding`, `GET /api/v1/admin/branding/assets/{kind}`. See [Branding](#branding) |
| Apps | `GET /apps`, `GET /apps/{appId}` (every reader); `POST /apps/{appId}/enable`, `/disable` (Product Owner, Scrum Master). See [Forges and apps](/en/api/forges-and-apps/#apps) |
| Planning poker | `GET /poker-votes` (open votes, or every vote of a story with `?storyId=`), `GET /poker-votes/{voteId}` (Product Owner, Scrum Master, team members); `POST /poker-votes?storyId=`, `POST .../{voteId}/reveal`, `/rounds`, `/estimate` (body `{"effort": 5}`), `/close` (Product Owner, Scrum Master); `PUT .../{voteId}/card` (body `{"card": "5"}`, Scrum Master, team members). See [Planning poker](/en/user-guide/apps/#planning-poker) and [its API](/en/api/forges-and-apps/#planning-poker) |
| Administration | Administrators only, under `/api/v1/admin`: `users` (`GET ?query=&state=ALL&page=0&size=20`, `GET /{id}`, `POST` with `{username, email, firstName, lastName, password}`, `PUT /{id}`, `PUT /{id}/enabled` with `{"enabled": false}`, `PUT /{id}/admin` with `{"admin": true}`, `POST /{id}/activation`, `PUT /{id}/password` with `{"password": ...}`), and `DELETE /api/v1/users/{id}/tokens` to revoke all of a user's tokens; `tags` (the instance tags, same operations as the project tags); `assistant-settings` (`GET`, `PUT`, `DELETE /api-key`, `POST /test`, see [Assistant](/en/administration/assistant/)); `audit-events` (`GET ?from=&to=&actor=&action=&outcome=&page=&size=`, `GET /export?format=CSV\|JSON`) and `audit-settings` (`GET`, `PUT` with `{"retentionDays": 365}`), see [Audit log](/en/administration/audit-log/); `programmatic-access` (`GET`, `PUT` with `{"personalTokensEnabled": true, "mcpEnabled": true}`, see [Access](/en/administration/access/)); `scripting` (`GET /status`, `POST /reload`, `GET /runs`, `GET /jobs`, `POST /jobs/{id}/retry`, `POST /schedules/{name}/run`, `POST /mappings/{name}/dry-run`, `/run`, see [Scripting](/en/integrations/scripting/)) |
| Search | `GET /api/v1/search?q=KAN-12&limit=5`, see [Search](#search) |
| Events | `GET /api/v1/events` (server-sent events), see [Live events](#live-events) |

The Product Owner ranks stories in the web application; through the API, the MCP tools and the command line
the Scrum Master can rank them too (`PUT /stories/{id}/rank`).

`PUT /tasks/{id}/state` takes `{"state": "IN_PROGRESS", "columnId": 12}`, and optionally `rank`, `storyId` and
`type`. When a column is given, its category sets the state. Moving a task into a full Kanban column gives 409
`WIP_LIMIT_REACHED`.

Enumerations used in bodies and filters:

- Story type: `USER_STORY`, `DEFECT`, `TECHNICAL`
- Story state: `SUGGESTED`, `ACCEPTED`, `ESTIMATED`, `PLANNED`, `IN_PROGRESS`, `DONE`
- Task state and column category: `TODO`, `IN_PROGRESS`, `DONE`; board: `SCRUM`, `KANBAN`; task type: `STORY`, `URGENT`, `RECURRENT`
- Release and sprint state: `WAIT`, `IN_PROGRESS`, `DONE`
- Project role: `PRODUCT_OWNER`, `SCRUM_MASTER`, `TEAM_MEMBER`, `STAKEHOLDER`; team role: `SCRUM_MASTER`, `TEAM_MEMBER`
- Project type: `SCRUM`, `KANBAN`; an operation meant for the other type gives 409 `PROJECT_TYPE_MISMATCH`
- Forge: `GITHUB`, `GITLAB`, `GITEA`, `FORGEJO`, `BITBUCKET_CLOUD` (Gitea and Forgejo need a `baseUrl`)

### Outside the table

- `/scim/v2/Users` and `/scim/v2/Groups`, with the discovery endpoints, serve your organisation's directory
  and need an administrator's token with the `kanop.scim` scope, see [Provisioning](/en/administration/provisioning/).
- `POST /api/v1/scm/webhooks/{connectionId}` receives the forge webhooks; the forge proves itself with the
  webhook secret, not a token, see [Set up the webhook](/en/user-guide/repositories/#set-up-the-webhook).
- `/api/v1/ext/...` are the [custom endpoints](/en/integrations/scripting/#custom-endpoints) of scripting,
  each with the authentication its file sets.
- `GET /api/v1/oauth/consent` gives the consent page the name of the client and the scopes it asks for, when
  an MCP client requests access; scripts have no use for it.

### Invitations

`POST /invitations` takes `{"email": "ann@example.org", "role": "STAKEHOLDER"}`, with the role
`PRODUCT_OWNER`, or `STAKEHOLDER` on a private project. Under `/api/v1/teams/{id}/invitations` the role is
`SCRUM_MASTER` or `TEAM_MEMBER`. Only the Scrum Master or the team owner invites.

The answer is 201 `{invitation, mailSent, link}`, where `link` is only filled when no mail was sent. Inviting
the same address again replaces the role and the link. A person sends at most 30 invitations an hour (429
`RATE_LIMITED`).

`POST /api/v1/auth/invitation` with `{"token": ...}` reads an invitation link without signing in, and
`POST /api/v1/auth/register` takes the same token as `invitationToken`. An expired or revoked link, or one
for another address, gives 400 `INVITATION_INVALID`.

### Portfolios

A portfolio groups up to 20 projects; a project belongs to at most one. `POST /api/v1/portfolios` takes
`{"fkey": "PF", "name": "Platform", "description": "...", "framework": "DEFAULT", "projectIds": [3, 4]}`:
the key has 1 to 10 uppercase letters or digits with at least one letter and is unique among portfolios,
`framework` is `DEFAULT` or `SAFE`, and the creator becomes the business owner. `PUT` takes the same body;
without `projectIds` the projects stay, with it the list replaces them and the projects left out leave the
portfolio. Deleting a portfolio leaves its projects in place.

Members read a portfolio, the business owner and administrators change and delete it; anyone else gets 404.
Each answer gives the caller's `role`, `BUSINESS_OWNER` or `STAKEHOLDER`. Only a Product Owner of a project
can add it to a portfolio (403 `PORTFOLIO_PROJECT_NOT_PRODUCT_OWNER`), a project already in another portfolio gives 409
`PORTFOLIO_PROJECT_TAKEN`, a 21st project 400 `PORTFOLIO_PROJECT_LIMIT` and a key in use 409
`PORTFOLIO_KEY_TAKEN`. With `KANOP_PORTFOLIO_CREATION_ENABLED=false`, only administrators create portfolios
(403 `PORTFOLIO_CREATION_DISABLED`). In `GET /api/v1/projects`, `inPortfolio` says whether a project already
belongs to a portfolio, without naming it.

A business owner acts as Product Owner of every project of the portfolio, a stakeholder of the portfolio reads
them as a Stakeholder, private projects included. Neither joins the team, and both lose these rights when the
project leaves the portfolio. The projects show in their `GET /api/v1/projects` with that role in `myRoles`.

Every member can list the members with `GET /{id}/members`. `PUT /{id}/members/{userId}` with
`{"role": "STAKEHOLDER"}` adds an active account or changes its role (409 `ACCOUNT_NOT_ACTIVE` otherwise);
a user holds one role. `DELETE /{id}/members/{userId}` removes a member; a member may also remove
themselves to leave. Otherwise both need a business owner or an administrator, and a portfolio keeps at least one
business owner (409 `PORTFOLIO_LAST_BUSINESS_OWNER`).

Invitations work as for projects (see [Invitations](#invitations)): business owners and administrators send
`{"email": "ann@example.org", "role": "BUSINESS_OWNER"}` to `POST /{id}/invitations`, with the role
`BUSINESS_OWNER` or `STAKEHOLDER`. An address has one pending invitation per portfolio, so inviting it again
changes the role. Someone who is already a member keeps their role when they accept.

`GET /api/v1/portfolios/{id}/alignment` compares the releases and sprints of the projects that are still to
end: each project's dates are the start (today at the earliest) and the end of each of them, and the lists are
cut to the shortest one. It answers `{status, alignedUntil, misaligned}`: `NOT_ENOUGH_DATES` when fewer than
two projects have such dates, `ALIGNED` with the last shared date, or `MISALIGNED` with the projects outside
the largest group that shares the same dates. `GET /api/v1/portfolios/{id}/progress` gives, for each project,
the points done in each closed sprint (its velocity) and in the current one (the stories done so far), by start
date. Both are open to the portfolio's members.

### Attachments

The `POST` is `multipart/form-data` with a `file` part; its file name is the name shown in Kanop. Any file
type is accepted, up to 4 MiB (413 `ATTACHMENT_TOO_LARGE`) and not empty (400 `ATTACHMENT_EMPTY`). An item
holds at most 200 files, a project 500 MiB together with its documentation attachments, and the files a user
added, in every project and space, 1 GiB by default (409 `ATTACHMENT_QUOTA_EXCEEDED`).

`GET /attachments/{id}/content` downloads the file with `Content-Disposition: attachment`, a type read from
the bytes, `nosniff` and a sandboxing `Content-Security-Policy`.

Everyone who reads the project reads and downloads attachments. The Product Owner, the Scrum Master and the
team members attach and delete them, except in an archived project. Stories, tasks, features, releases and
sprints carry an `attachmentCount`.

### Users

`GET /api/v1/users?query=dur` needs 2 characters or more. It returns the enabled users whose username, first
or last name contains the query, among the people who share a team or a project with the caller, plus the
user whose username is exactly the query. Administrators search every user.

`GET /api/v1/users/{id}/photo` answers the user, an administrator, or someone who shares a team or a project
with the user. Anyone else gets 404 `PHOTO_NOT_FOUND`, as for a user without a photo.

### Branding

`GET /api/v1/branding` and `GET /api/v1/branding/assets/{kind}` need no authentication. `kind` is `logo-dark`,
`logo-light` or `favicon`. Without a branding folder they return the Kanop defaults.

Administrators also have `GET /api/v1/admin/branding`, the branding folder as read at startup (`folder`,
`folderError`, `branding`, and `items` with the `source`, `file` and `error` of
each item, `ignoredKeys`), and `GET /api/v1/admin/branding/assets/{kind}`, which serves the folder's files.
The API cannot change the branding: it is set in the folder. See
[Branding](/en/administration/branding/).

## Documentation pages

Project pages live under `/api/v1/projects/{projectId}/docs`. Everyone who reads the project reads them. The
Product Owner, the Scrum Master and the team members write the pages and their attachments, except in an
archived project.

| Operation | Endpoint |
| --- | --- |
| Tree of pages, without bodies | `GET /docs/pages` |
| Create a page | `POST /docs/pages` with `{"title": "Guide", "parentId": 4, "rank": 1, "body": "# Guide"}` |
| Read, save, delete | `GET`, `PUT`, `DELETE /docs/pages/{id}` |
| Move | `POST /docs/pages/{id}/move` with `{"parentId": null, "rank": 2}` |
| Sections | `GET /docs/pages/{id}/sections`, `POST /docs/pages/{id}/sections` |
| Replace part of the body | `PATCH /docs/pages/{id}/body` |
| Versions | `GET /docs/pages/{id}/versions`, `GET /docs/pages/{id}/versions/{n}`, `GET /docs/pages/{id}/diff?from=1&to=3`, `POST /docs/pages/{id}/versions/{n}/restore` |
| Attachments | `GET`, `POST /docs/pages/{id}/attachments`; `GET`, `PUT /docs/attachments/{id}/content`; `DELETE /docs/attachments/{id}` |
| References | `POST /docs/references/resolve`; `GET /stories/{id}/doc-pages`, `/tasks/{id}/doc-pages`, `/features/{id}/doc-pages` |
| Pages linked to code | `GET`, `PUT`, `DELETE /docs/pages/{id}/code-link`; `POST /docs/pages/{id}/reviewed`; `GET /docs/reviews` |

### Saving without overwriting someone else

A body holds up to 512 KiB. `PUT` takes `{"title", "body", "baseVersion"}`. If the page was saved since
`baseVersion`, the call gives 409 `DOC_PAGE_CONFLICT` with `currentVersion`, and nothing is lost. `DELETE`
removes the subpages too, and moving a page under itself or one of its descendants gives 409
`DOC_PAGE_CYCLE`. A project or a space holds up to 2000 pages: one more gives 409 `DOC_QUOTA_EXCEEDED`. A page
keeps its 100 latest versions, and a save past them deletes the oldest. Both numbers are [configurable](/en/administration/configuration/#storage-and-search-limits).

To change one part of a long page without sending it all, work by section. `GET .../sections` lists the
sections with their `heading`, `level`, `anchor` and `text`. A section runs from an ATX heading to the next
heading of the same or a higher level, ignoring headings in code blocks, and `text` is the exact part of the
body. The text before the first heading comes first, as a section with `level` 0, an empty `heading` and the
anchor `intro`; a page without headings is a single such section.

`PATCH .../body` with `{"baseVersion", "original", "replacement"}` replaces one part of the body. It still
applies when the page was saved since `baseVersion`, as long as `original` occurs exactly once in the current
body; otherwise it gives 409 `DOC_PAGE_CONFLICT`.

`POST .../sections` with `{"baseVersion", "after", "heading", "level", "text"}` adds a section (a heading of
level 1 to 6, then its text). It goes right after the section whose exact text is `after`, or at the end of
the body when `after` is empty or absent. `after` is a whole section as `GET .../sections` returns it,
subsections included; it must occur exactly once in the current body and still be a whole section there,
otherwise 409 `DOC_PAGE_CONFLICT`. A `text` that leaves a code block open, or adding at the end of a page that
ends inside one, gives 400 `VALIDATION_ERROR`.

### History

`GET .../versions` lists the versions, newest first, without bodies. `GET .../diff?from=1&to=3` compares two
of them line by line: `SAME`, `ADDED` and `REMOVED` lines carry their line numbers in each version. Unchanged
runs longer than 6 lines become one `SKIPPED` line with a `count`, keeping 3 lines next to each change. Past
5,000 lines the diff ends with one `OMITTED` line whose `count` is the number of lines left out.

`POST .../versions/{n}/restore` with `{"baseVersion": 3}` saves version n as the next version, so the history
is kept. It gives 409 `DOC_PAGE_CONFLICT` when `baseVersion` is not the current version. An unknown version
gives 404 `DOC_PAGE_NOT_FOUND`.

### Attachments of a page

`POST .../attachments` is `multipart/form-data` with a `file` part, whose file name is the name shown, and a
`kind`: `IMAGE` for PNG or JPEG, `DRAWIO` for a `.drawio.svg` diagram. The `PUT` of `.../content` takes a
`file` of the same kind. Images are re-encoded without metadata and scaled down to 2048 pixels, and the
content is served with its own sandboxing `Content-Security-Policy`.

The type is read from the bytes. The refusals:

| Status | Code | Cause |
| --- | --- | --- |
| 415 | `DOC_ATTACHMENT_TYPE` | another type, or a kind that does not match |
| 400 | `DOC_ATTACHMENT_INVALID` | damaged file, over 4096 pixels per side, SVG over its drawing budgets or in XML 1.1 |
| 413 | `DOC_ATTACHMENT_TOO_LARGE` | over 4 MiB |
| 409 | `DOC_QUOTA_EXCEEDED` | over 200 files per page, 500 MiB per project, or the files the user added over their limit, 1 GiB by default |
| 409 | `DOC_DRAWIO_DISABLED` | a diagram while draw.io is turned off |

### References

`GET /docs/pages/{id}` returns `references`: the items cited in the body, outside code, that the caller can
read. They are written `KAN-12` for a story, `KAN-T12` for a task, `KAN-F3` for a feature and `KAN-D4` for a
page. Each comes with `reference`, `type`, `id`, `projectId`, `name`, `state` and `projectType`, plus
`storyId`, `storyState` and `sprintId` for a task. A page of a documentation space (`ARCH-D1`) has a
`spaceId` and a null `projectId`, and resolves only for the readers of the space.

`POST /docs/references/resolve` with `{"references": ["KAN-12", "KAN-T3"]}` (at most 200) resolves references
as typed; unknown or unreadable ones are left out. `GET /stories/{id}/doc-pages`, and the same for tasks and
features, lists the pages citing the item that the caller can read. They come as tree nodes with `projectId`
and `projectKey` (`spaceId` and `spaceKey` for a page of a space), the item's own project first.

### Pages linked to code

These endpoints belong to the doc-code-links app. A page is linked to one repository of the project and 1 to
20 paths relative to its root: a file, a folder, or a pattern with `*`, `**` and `?`. When a pull or merge
request that changes one of these paths is merged into the default branch, the page is flagged once for
review.

- `GET .../code-link` returns `repositoryId` (null without a link), `paths`, `toReview` and the pending
  `reviews`, each with the `number`, `title`, `url`, `mergedAt` and `flaggedAt` of the request.
- `PUT .../code-link` with `{"repositoryId": 7, "paths": ["src/auth/**", "docs/setup.md"]}` sets the link. A
  new repository drops the pending reviews.
- `POST .../reviewed` marks the page reviewed. `GET /docs/reviews` lists the pages to review with their
  repository, `repositoryPath`, `repositoryWebUrl` and pending reviews.

Everyone who reads the project reads the links. The Product Owner, the Scrum Master and the team set and
remove them. Setting a link needs the app to be enabled (409 `APP_DISABLED`). A Bitbucket
repository gives 409 `SCM_CHANGED_FILES_UNSUPPORTED`, and a repository of another project 404
`SCM_REPOSITORY_NOT_FOUND`.

### Documentation spaces

A space holds pages that belong to no project. Its pages have references such as `ARCH-D1`, and it has its
own members:

| Role | Can |
| --- | --- |
| `READER` | read the pages and comment |
| `WRITER` | also write the pages |
| `MANAGER` | also rename or delete the space, choose its members and manage the comments |

- `GET /api/v1/doc-spaces` lists the caller's spaces with their `role`; an administrator gets every space.
- `POST /api/v1/doc-spaces` with `{"key": "ARCH", "name": "Architecture"}` is for administrators, and the
  creator becomes manager. The key follows the project key rule and cannot be a project key (409
  `DOC_SPACE_KEY_TAKEN`).
- `GET`, `PUT` (`{"name": ...}`) and `DELETE /api/v1/doc-spaces/{id}`.
- `GET /api/v1/doc-spaces/{id}/members`, `PUT /api/v1/doc-spaces/{id}/members/{userId}` with
  `{"role": "READER"|"WRITER"|"MANAGER"}`, `DELETE /api/v1/doc-spaces/{id}/members/{userId}`. The last
  manager cannot be removed or downgraded (409 `DOC_SPACE_LAST_MANAGER`).

The pages of a space use the paths of project pages with `/api/v1/doc-spaces/{id}` in place of
`/api/v1/projects/{id}/docs`, with the same bodies and answers: `.../pages`, `.../pages/{pageId}` and its
`/move`, `/sections`, `/body`, `/versions`, `/versions/{n}`, `/diff`, `/versions/{n}/restore` and
`/attachments`; `.../attachments/{attachmentId}` and its `/content`; `POST .../references/resolve`. Comments
are `GET`, `POST /api/v1/doc-spaces/{id}/doc-pages/{pageId}/comments` and `PUT`,
`DELETE /api/v1/doc-spaces/{id}/comments/{commentId}`.

A non-member gets 404 `DOC_SPACE_NOT_FOUND`, and a token limited to some projects reaches no space. A space
holds 500 MiB of attachments.

## Search

`GET /api/v1/search?q=` searches the stories, tasks, features and documentation pages of the projects the
user can read, and the pages of the documentation spaces the user belongs to. It follows the rules of the
[search field](/en/user-guide/details/#search):

- `KAN-12` is a story, `KAN-T12` a task, `KAN-F3` a feature, `KAN-D4` a page;
- a number finds any item with that uid;
- other text finds the items holding every word, each word in the name or the description (for a page, its
  title or its body).

A search that runs longer than 5 seconds stops with 503 `SEARCH_TIMEOUT`. The limit is
[configurable](/en/administration/configuration/#storage-and-search-limits).

```bash
curl -H "Authorization: Bearer $TOKEN" "https://kanop.example.org/api/v1/search?q=KAN-12"
```

```json
{
  "stories": {
    "items": [
      { "type": "STORY", "id": 42, "uid": 12, "reference": "KAN-12", "name": "Login page",
        "state": "IN_PROGRESS", "excerpt": null, "projectId": 3, "projectKey": "KAN", "projectName": "Kanop",
        "projectType": "SCRUM", "storyId": null, "storyState": null, "sprintId": null }
    ],
    "more": false
  },
  "tasks": { "items": [], "more": false },
  "features": { "items": [], "more": false }
}
```

The answer has the groups `stories`, `tasks`, `features` and `pages`. A page's `name` is its title and its
`state` is null. A task also carries `storyId`, `storyState` and `sprintId`, which tell the page that shows
it. A feature has no `reference`. `excerpt` is plain text of the description or body around the first word
found, about 180 characters with `…` where it is cut, and null when the words are only in the name.

| Parameter | Meaning |
| --- | --- |
| `q` | 2 to 100 characters |
| `limit` | 1 to 20, default 5, items per group; `more` says that other items follow |
| `page` | 0 to 500, default 0; reads the items from `page × limit` on |
| `projectId`, `projectKey` | keep one project; `projectKey` also takes a space key, `projectId` leaves space pages out |
| `type` | repeatable: `STORY`, `TASK`, `FEATURE`, `DOC_PAGE`; the other groups come back empty |

`limit` and `page` out of range give 400 `VALIDATION_ERROR`. A private project the user cannot read adds
nothing to the answer, even when its `projectId` is given. A hit on a page of a documentation space has
`spaceId`, `spaceKey` and `spaceName`, and null project fields.

## Live events

`GET /api/v1/events` streams the changes of the projects the user can read, as server-sent events. The web UI
uses it for its [live updates](/en/user-guide/live-updates/), and a script can follow the same changes:

```bash
curl -N -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/events
```

```text
retry:3000
:connected

id:1763215200000017
event:story.moved
data:{"projectId":3,"entity":"story","id":42,"change":"moved","actorId":7,"originClientId":null,"item":{"id":42,"state":"PLANNED",...}}
```

The event name is `<entity>.<change>`. `item` is what the REST API returns for that item after the change,
and `null` for `deleted`.

| Entities | Changes |
| --- | --- |
| `project`, `story`, `task`, `feature`, `acceptanceTest`, `sprint`, `release`, `comment`, `boardColumn`, `member`, `team`, `activity`, `docPage` (the tree entry, without the body), `docAttachment` (without its content), `attachment` (a file of a work item, without its content) | `created`, `updated`, `deleted`, `moved` (state, sprint, story, column or lane), `ranked` (order only), `activated` and `closed` (sprints and releases), `changed` (members) |

A task change also sends its story and its sprint, and a new `attachment` is followed by its item with the
new `attachmentCount`, so that counters stay right. Two events concern only you: `membership.changed` (your
roles in a project; `item` is null when you lost access) and `activity.unread` (a new entry for the
notifications bell). `?watch=3,7` adds up to 20 public projects you are not a member of.

### Reconnecting

The stream sends the comment `:keep-alive` every 25 seconds and ends after 30 minutes. Reconnect with the
`Last-Event-ID` header, or `?lastEventId=`, to get the events after that id. When the id is older than the
last 10 minutes or 2,000 events, or the missed events are more than one client may have waiting (1,000
messages or 1 MB), the stream sends one `reset` event instead: read the data again.

A request sent with `X-Kanop-Client: <id>` (letters, digits, `-` and `_`, 64 at most) gets that id back as
`originClientId` on its author's streams, so a client can skip its own changes.

A user has at most 10 streams; an eleventh closes the oldest. When the server does not open a stream, it
answers:

| Status | When |
| --- | --- |
| 401 | no authentication |
| 400 | invalid `watch` |
| 204 | live updates are turned off, see [Configuration](/en/administration/configuration/#live-updates) |
| 429 | the user opened 20 streams within the last minute; wait a few seconds before reconnecting |
| 503 | the server holds its maximum of streams |

## Errors

Errors have a stable code, a message and, for validation errors, the invalid fields:

```json
{ "code": "VALIDATION_ERROR", "message": "Validation failed", "fields": { "name": "at most 100 characters" } }
```

Each field gets one message in plain words: `required`, `must not be blank`, `at most 100 characters`,
`between 12 and 128 characters`, `at most 20 items`, `at least 0`, `invalid format`. An element of a list is
named by its position, for example `tags[1]`. The rejected value is never repeated.

A missing or invalid token gives 401. A user who can read a project but not change it gets 403 `FORBIDDEN`.
A project the user cannot read gives 404, so that its existence is not revealed.

A missing required query parameter or header, a parameter that cannot be converted (text where a number or a
date is expected) and a malformed JSON body give 400 `INVALID_REQUEST`. The message names the problem, for
example `Missing parameter to`, `Malformed parameter from` or `Missing header X-Request-Id`.

Under `/api/`, requests that match no operation get the same error body:

| Case | Status | Code | Message |
|------|--------|------|---------|
| No operation at this path | 404 | `NOT_FOUND` | `Resource not found` |
| The path exists, not for this method | 405 | `METHOD_NOT_ALLOWED` | `Method DELETE is not allowed`; the `Allow` header lists the accepted methods |
| A body in a content type the operation does not read | 415 | `UNSUPPORTED_MEDIA_TYPE` | `Content type text/plain is not supported`; send `application/json` |
