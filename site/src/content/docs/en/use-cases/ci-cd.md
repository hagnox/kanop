---
title: CI/CD integration
description: A build pipeline files defects, closes tasks and comments on stories through the REST API.
---

The Payments team wants its pipeline to report into Kanop: a defect when the nightly build fails, a comment on
the story when it reaches staging, and the task closed once it is deployed.

## Give the pipeline its own account

1. Ask an administrator to create an account for the pipeline, for example `ci-bot`, with **New user** in
   **Settings → Instance → Users**: self-registration is off unless the server turns it on.
2. Give it the project role it needs. A stakeholder (private projects only) can file stories and comment. To
   close tasks someone else holds, it must be Scrum Master or Product Owner: a team member only changes the tasks it created,
   holds, or that nobody holds yet.
3. Check with the administrator that personal access tokens are on in **Settings → Instance → Access**: they are
   off on a new installation. Then sign in as `ci-bot`, open **Settings → My account → Access tokens**, and create a token with
   the **REST API** scope. Pick an expiry that matches your rotation, up to 365 days.
4. Copy the token right away, since it is shown only once, and store it as a secret of the CI system, for
   example `KANOP_TOKEN`.

![Access tokens page with a CI token and an MCP token](../../../../assets/screenshots/en/light/access-tokens.png)

Check the token from a terminal, with its value in `TOKEN`, before using it in a pipeline. The answer lists the projects of `ci-bot`
with their `id`, which the calls below use; 401 means the token was not copied whole, 403
`PERSONAL_TOKENS_DISABLED` that tokens are still off.

```bash
curl -sS -H "Authorization: Bearer $TOKEN" https://kanop.example.org/api/v1/projects
```

The token can do what `ci-bot` can do in its projects, nothing more. It stops working when it expires, when it
is revoked, or when the password of `ci-bot` changes.

## File a defect when the nightly build fails

In a GitHub Actions workflow, add a step that runs only on failure. Project 3 is the id returned by
`GET /api/v1/projects`. All the examples take the address of Kanop from `KANOP` and the token from `TOKEN`.

```yaml
- name: File a Kanop defect
  if: failure()
  env:
    KANOP: https://kanop.example.org
    TOKEN: ${{ secrets.KANOP_TOKEN }}
  run: |
    curl -sf -X POST "$KANOP/api/v1/projects/3/stories" \
      -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
      -d "{\"name\": \"Build ${GITHUB_RUN_NUMBER} failed\", \"type\": \"DEFECT\", \"origin\": \"${GITHUB_REPOSITORY}\"}"
```

The defect lands in the sandbox, where the Product Owner accepts it or deletes it. Two stories of a project
cannot have the same name, so the run number goes in the name.

## Comment when a story reaches staging

```bash
curl -sf -X POST "$KANOP/api/v1/projects/3/stories/57/comments" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"body": "Deployed to staging in pipeline 1290.\nhttps://staging.example.org"}'
```

The followers of the story get the comment by email.

## Close the task after deployment

```bash
curl -sf -X PUT "$KANOP/api/v1/projects/3/tasks/118/state" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"state": "DONE"}'
```

This works only while the task's sprint is in progress; otherwise the call fails with 409 `SPRINT_NOT_IN_PROGRESS`.
When the last task of a story is done, the story is done too, unless the project turned that preference off.

## Publish the burndown

A scheduled job can push the sprint numbers to a dashboard:

```bash
SPRINT=$(curl -sf -H "Authorization: Bearer $TOKEN" \
  "$KANOP/api/v1/projects/3/sprints?state=IN_PROGRESS" | jq '.[0].id')
curl -sf -H "Authorization: Bearer $TOKEN" "$KANOP/api/v1/projects/3/sprints/$SPRINT/report" \
  | jq -r '.days[] | [.date, .remaining, .ideal] | @csv'
```

More calls: [Integration recipes](/en/integrations/rest-recipes/) and [REST API](/en/api/rest/).
