---
title: Integration recipes
description: curl examples against the Kanop REST API for CI, reporting and team set-up.
---

Ask an administrator to enable personal access tokens, then
[create a token](/en/api/rest/#authenticate-with-a-personal-access-token) with the `kanop.api` scope.
In Bash, replace the example URL with your instance address and paste the token at the prompt.
In CI, supply `TOKEN` from the pipeline's secrets.

```bash
export KANOP=https://kanop.example.org
read -rsp 'Kanop token: ' TOKEN
printf '\n'
curl -fsS -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/projects"
```

Find the project's `id` in the response. Replace `3` with that ID in the examples and check the other IDs
before making changes. With `-f`, curl returns a nonzero exit code for HTTP 4xx and 5xx responses.
Configure the pipeline to stop the step on failure.

## File a defect when the nightly build fails

Here the token belongs to a `ci-bot` account, team member of project 3. The defect lands in the sandbox,
where the Product Owner accepts or discards it.

```bash
curl -sf -X POST "$KANOP/api/v1/projects/3/stories" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
        "name": "Nightly build failed on main",
        "type": "DEFECT",
        "description": "Pipeline 1287: integration tests failed. See the CI log.",
        "origin": "nightly CI"
      }'
```

The call answers 201 with the new story, whose `uid` is the number shown on its card.

In a GitHub Actions workflow, the same call is a step that runs when the job fails:

```yaml
- name: File a Kanop defect
  if: failure()
  env:
    TOKEN: ${{ secrets.KANOP_TOKEN }}
  run: |
    curl -sf -X POST "https://kanop.example.org/api/v1/projects/3/stories" \
      -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
      -d "{\"name\": \"Build ${GITHUB_RUN_NUMBER} failed\", \"type\": \"DEFECT\", \"origin\": \"${GITHUB_REPOSITORY}\"}"
```

Story names are unique in a project, and a second story with the same name is refused with 409
`STORY_NAME_TAKEN`. Put the run number in the name to file one story per failure.

## Close a task from a deployment script

```bash
curl -sf -X PUT "$KANOP/api/v1/projects/3/tasks/118/state" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"state": "DONE"}'
```

The token's user must be allowed to change the task: its responsible, its creator, the Product Owner or the
Scrum Master. Any team member can also move an unassigned task, and becomes its responsible. In a Scrum
project the sprint must be in progress, otherwise the call fails with 409 `SPRINT_NOT_IN_PROGRESS`. When the
last task of a story is done, the story is done too.

## Feed the sprint burndown to a dashboard

Find the sprint in progress, then read its report:

```bash
SPRINT=$(curl -sf -H "Authorization: Bearer $TOKEN" \
  "$KANOP/api/v1/projects/3/sprints?state=IN_PROGRESS" | jq '.[0].id')

curl -sf -H "Authorization: Bearer $TOKEN" \
  "$KANOP/api/v1/projects/3/sprints/$SPRINT/report" \
  | jq -r '.days[] | [.date, .remaining, .ideal, .doneTasks, .tasks] | @csv'
```

Each day of the report has `date`, `remaining`, `ideal`, `spent`, `tasks`, `doneTasks`, `stories`,
`doneStories`, `points` and `donePoints`. The release report (`GET .../releases/{id}/report`) gives the
scope, done points, capacity and velocity of each sprint.

## Export the backlog

```bash
curl -sf -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/projects/3/stories?bucket=BACKLOG" \
  | jq -r '.[] | [.uid, .name, .type, .state, .effort] | @csv' > backlog.csv
```

Stories come back in rank order.

## Set up a team from a list

With a Scrum Master's token, add people to a project: look each user up by name, then set their roles.

```bash
for login in alice bob carol; do
  id=$(curl -sf -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/users?query=$login" \
    | jq --arg u "$login" '.[] | select(.username == $u) | .id')
  curl -sf -X PUT "$KANOP/api/v1/projects/3/members/$id" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d '{"roles": ["TEAM_MEMBER"]}'
done
```

The allowed role sets are `["PRODUCT_OWNER"]`, `["SCRUM_MASTER"]`, `["PRODUCT_OWNER", "SCRUM_MASTER"]`,
`["TEAM_MEMBER"]` and `["STAKEHOLDER"]`, the last one on private projects only.

## Comment on a story from CI

When a pipeline deploys a story to staging, it can say so in a comment. The story's followers get the text
by email.

```bash
curl -sf -X POST "$KANOP/api/v1/projects/3/stories/57/comments" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"body": "Deployed to staging in pipeline 1290.\nhttps://staging.example.org"}'
```

The same call works on `/tasks/{id}/comments` and `/features/{id}/comments`. Any project member can comment,
stakeholders included, so a `ci-bot` account with the stakeholder role on a private project is enough.

## Follow a story with a bot account

A bot account can follow stories so that its address, a team mailing list for example, receives their
notifications. Or it can follow them and keep its mailbox quiet by turning email notifications off:

```bash
curl -sf -X PUT "$KANOP/api/v1/projects/3/stories/57/follow" -H "Authorization: Bearer $TOKEN"

curl -sf -X PUT "$KANOP/api/v1/me/preferences" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"emailNotifications": false, "language": "en"}'
```

`GET .../stories/57/followers` returns `count`, `following` (whether the token's user follows the story) and
the list of followers.
