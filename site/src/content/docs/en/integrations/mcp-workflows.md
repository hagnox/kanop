---
title: MCP workflows
description: What an MCP client does with Kanop's tools, and where the permission checks apply.
---

An MCP client calls the tools listed on the [MCP server](/en/api/mcp/) page on behalf of the user whose token
it holds. Here are a few requests and the tool calls they turn into.

## Prepare a sprint

"In project SHOP, create the sprint for next week in the current release and plan the three highest-ranked
estimated stories into it."

1. `list_projects` to find the id of `SHOP`.
2. `list_releases`, then `create_sprint` with the dates.
3. `list_stories` on the backlog bucket, then `plan_story` three times.

The token's user must be Product Owner or Scrum Master of `SHOP`. Otherwise `create_sprint` returns an error
result with the code `FORBIDDEN`, and nothing is created.

## Triage the sandbox

"List the suggested stories of SHOP that mention payment, accept them and estimate each at 3 points."

The client calls `list_stories`, then `accept_story` and `estimate_story` for each story. Only the Product
Owner accepts; the Product Owner, the Scrum Master and the team members estimate. A Scrum Master or team
member who is not also Product Owner gets an error on the accept step: roles behave exactly as in the UI.

## Daily stand-up summary

"What is left in the current sprint of SHOP, who works on what, and is the burndown on track?"

The client calls `list_sprints`, `list_sprint_tasks` and `get_sprint_report`. All three only read, so a
stakeholder's token is enough.

## Answer a discussion

"Show me the comments on story 57 of SHOP, reply that the fix is in review, and follow the story."

The client calls `list_comments` with the target type `STORY`, then `add_comment` and `follow_story`. The
comment is posted as the token's user and its followers get an email. Only that same user can edit it later
with `update_comment`.

## Keep the client's rights narrow

- Create one token per client, with the scope `kanop.mcp` only and the shortest expiry that fits.
- For a client that only reads, create a read-only token limited to the projects it needs (see
  [Tokens](/en/administration/tokens/#access-level-and-projects)).
- Revoke the token in **Settings → My account → Access tokens** once the client is no longer used.
