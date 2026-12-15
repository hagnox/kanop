---
title: Forges and apps
description: REST endpoints, MCP tools and commands for forge connections, issue sync, project apps, retrospective boards and planning poker, with their answers and errors.
---

What the [Code](/en/user-guide/repositories/) and [Apps](/en/user-guide/apps/) pages do in the interface, you
can also do through the [REST API](/en/api/rest/), the [MCP tools](/en/api/mcp/#tools) and the
[command line](/en/api/cli/). This page gives the endpoint, tool and command for each action, with the
answers and errors. Calls run with the rights of the caller, as in the interface.

## Forges

The REST endpoints are under `/api/v1/projects/{projectId}/scm` (`connections`, `repositories`, `settings`,
`rules`, `release-tags`, `stories/{id}/dev-links`, `tasks/{id}/dev-links`, `repositories/{id}/issues`,
`repositories/{id}/issues/import`, `repositories/{id}/issue-sync`), plus
`POST /api/v1/projects/{projectId}/stories/{id}/scm/branches`. The MCP tools of the forges group cover
everything except creating a connection and setting its secrets, which stay in the interface and the REST API.

Turning on the branch rule in a Scrum project answers `409 PROJECT_TYPE_MISMATCH`. Turning on any rule without
the forge automation app answers `409 APP_DISABLED`; turning a rule off always works.

### Issue sync

| Action | REST | MCP | Command line |
| --- | --- | --- | --- |
| Turn the issue sync on | `PUT /api/v1/projects/{id}/scm/repositories/{repositoryId}/issue-sync` | `start_issue_sync` | `kanop issue-sync start --project KEY --repository 4` |
| Turn it off | `DELETE .../repositories/{repositoryId}/issue-sync` | `stop_issue_sync` | `kanop issue-sync stop --project KEY --repository 4` |

Both return the repository, whose `issueSync` is `{"by", "since"}` while the sync is on and `null` otherwise.
Turning on a sync that is already on keeps its user. Without the app, turning it on answers
`409 APP_DISABLED`; a Bitbucket Cloud repository answers `409 ISSUE_SYNC_UNSUPPORTED`.

## Apps

| Action | REST | MCP | Command line |
| --- | --- | --- | --- |
| List the apps of a project | `GET /api/v1/projects/{id}/apps` | `list_apps` | `kanop app list --project KEY` |
| Enable an app | `POST /api/v1/projects/{id}/apps/{appId}/enable` | `enable_app` | `kanop app enable --project KEY --app forge-automation` |
| Disable an app | `POST /api/v1/projects/{id}/apps/{appId}/disable` | `disable_app` | `kanop app disable --project KEY --app forge-automation` |

Each app comes back as JSON:

```json
{
  "id": "forge-automation",
  "name": "Forge automation",
  "description": "Moves stories and tasks from forge events...",
  "docsPath": "user-guide/apps/",
  "enabled": true,
  "active": true,
  "updatedAt": "2026-11-18T10:00:00Z",
  "updatedBy": { "id": 3, "username": "pauline", "firstName": "Pauline", "lastName": "Martin", "photoUrl": null }
}
```

`name` and `description` are in English for API clients; the interface translates them. The Documentation
links of the apps point to `KANOP_DOCS_URL`, see [Configuration](/en/administration/configuration/).

`active` is the same as `enabled`: an enabled app acts. Enabling an unknown app answers
`404 APP_NOT_FOUND`, a member who is neither Product Owner nor Scrum Master `403`. An app's own writes that need
it enabled (turning on a forge rule or an issue sync, setting a page's code link, adding a draw.io diagram)
answer `409 APP_DISABLED` while it is disabled.

The project itself (`GET /api/v1/projects/{id}`, `get_project`) lists its enabled apps in `apps`, each with
`active`. A reader of a public project who is not a member gets the catalogue entry and `active` only:
`enabled`, `updatedAt` and `updatedBy` are `null`.

## Retrospective boards

Every answer is the board as the caller sees it. A card has no author field: `mine` says whether you wrote it,
`voted` whether you voted for it, and an edited card gives `edited: true`, never an edit time. Live updates
come as `retrospective.created`, `retrospective.updated` and `retrospective.closed` events, to members only,
with the board id and nothing about who acted; the page then reads the board again.

| Action | REST | MCP | Command line |
| --- | --- | --- | --- |
| List the boards | `GET /api/v1/projects/{id}/retrospectives[?sprintId=]` | `list_retrospectives` | `kanop retrospective list --project KEY` |
| Read a board | `GET /api/v1/projects/{id}/retrospectives/{boardId}` | `get_retrospective` | `kanop retrospective get --project KEY --retrospective 3` |
| Open the board of a sprint | `POST /api/v1/projects/{id}/retrospectives` `{"sprintId", "template"}` | `open_retrospective` | `kanop retrospective open --project KEY --sprint 12` |
| Close a board | `POST .../retrospectives/{boardId}/close` | `close_retrospective` | `kanop retrospective close --project KEY --retrospective 3` |
| Add a card | `POST .../retrospectives/{boardId}/cards` `{"column", "text"}` | `add_retrospective_card` | `kanop retrospective add-card --project KEY --retrospective 3 --column keep --text "..."` |
| Change or delete your card | `PUT` or `DELETE .../cards/{cardId}` | `update_retrospective_card`, `delete_retrospective_card` | `kanop retrospective update-card`, `delete-card` |
| Vote, take a vote back | `POST` or `DELETE .../cards/{cardId}/vote` | `vote_retrospective_card`, `unvote_retrospective_card` | `kanop retrospective vote-card`, `unvote-card` |
| Turn a card into an action | `POST .../retrospectives/{boardId}/cards/{cardId}/action` `{"kind": "TASK" or "STORY", "taskType", "name"}` | `create_retrospective_action` | `kanop retrospective-action create --project KEY --retrospective 3 --card 7 --kind TASK` |

Card texts keep line breaks and tabs; other control, format and line separator characters are refused. The
errors are `409 RETROSPECTIVE_CARD_LIMIT` (card limits), `RETROSPECTIVE_NO_VOTES_LEFT` (a fourth vote),
`RETROSPECTIVE_CLOSED` (a write on a closed board), `RETROSPECTIVE_EXISTS` (a second board for a sprint),
`RETROSPECTIVE_ACTION_EXISTS` (a second action for a card), `NO_NEXT_SPRINT` and `SPRINT_DONE` (no sprint
to take the task). While the app is disabled, every call, reads included, answers `409 APP_DISABLED`.

## Planning poker

| Action | REST | MCP | Command line |
| --- | --- | --- | --- |
| Open votes of a project, or every vote of a story | `GET /api/v1/projects/{id}/poker-votes[?storyId=]` | `list_poker_votes` | `kanop poker-vote list --project KEY` |
| Open a vote | `POST /api/v1/projects/{id}/poker-votes?storyId=` | `open_poker_vote` | `kanop poker-vote open --project KEY --story 42` |
| Play a card | `PUT .../poker-votes/{voteId}/card` `{"card": "5"}` | `play_poker_vote_card` | `kanop poker-vote play-card --project KEY --vote 7 --card 5` |
| Reveal | `POST .../poker-votes/{voteId}/reveal` | `reveal_poker_vote` | `kanop poker-vote reveal --project KEY --vote 7` |
| New round | `POST .../poker-votes/{voteId}/rounds` | `start_poker_vote_round` | `kanop poker-vote start-round --project KEY --vote 7` |
| Set the estimate | `POST .../poker-votes/{voteId}/estimate` `{"effort": 5}` | `estimate_poker_vote` | `kanop poker-vote estimate --project KEY --vote 7 --effort 5` |
| Close without estimate | `POST .../poker-votes/{voteId}/close` | `close_poker_vote` | `kanop poker-vote close --project KEY --vote 7` |

A vote comes back with `state` (`OPEN`, `CLOSED`), `cards` (the deck), `voters`, the current `round` and
`roundState` (`VOTING`, `REVEALED`), `rounds` (each with `votes`: voter and `card`, `null` until the round is
revealed), `myCard` (your card in the current round) and `estimate`. The errors are
`409 POKER_VOTE_ALREADY_OPEN`, `POKER_LIMIT_REACHED` (21st round), `INVALID_POKER_STATE` (voting after the
reveal, estimating before it), `INVALID_STORY_STATE` (a story that is not accepted or estimated) and
`404 POKER_VOTE_NOT_FOUND`. While the app is disabled, every write answers
`409 APP_DISABLED`. The `estimate_story` tool keeps working whatever the state of the app.
