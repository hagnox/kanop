---
title: An MCP assistant
description: Connect an MCP client to Kanop and let it summarise a sprint or triage the sandbox within your rights.
---

Kanop serves the Model Context Protocol at `/mcp`. An MCP client connected with your credentials sees the
Kanop tools and calls them as you: it can do what you can do in the web interface, and nothing else.

## Connect a client

An administrator first turns on the MCP server, and the personal access tokens that step 1 needs, in
**Settings → Instance → Access**: both are off on a new installation.

1. Open **Settings → My account → Access tokens** and create a token with the **MCP** scope and a short expiry.
2. The token is shown once, with a ready-made MCP client configuration. Copy it into your client:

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

A client that supports OAuth can sign in instead, as the public client `kanop-mcp` with the authorization
code flow and PKCE, and no token is copied. The administrator must first add the client's callback address to
`KANOP_OAUTH_REDIRECT_URIS` (see [Configuration](/en/administration/configuration/)); only
`http://127.0.0.1:6274/oauth/callback` is accepted by default. See [Tokens](/en/administration/tokens/).

## Sprint summary before the stand-up

Request: "What is left in the current sprint of PAY, who works on what, and is the burndown on track?"

The client calls `list_projects` to find `PAY`, then `list_sprints`, `list_sprint_tasks` and
`get_sprint_report`. These tools only read, so a stakeholder's token is enough. The answer comes from the same
data as the task board and its remaining time chart.

![Task board of the sprint the summary is built from](../../../../assets/screenshots/en/light/board.png)

## Triage the sandbox

Request: "List the suggested stories of PAY about refunds, accept them, and attach them to the Refunds feature."

The client calls `list_stories` on the sandbox and `list_features`, then `accept_story` and `update_story`.
Only the Product Owner can accept a story: with a team member's token, `accept_story` returns an error and
nothing changes.

## Reply in a discussion

Request: "Show me the comments on PAY-4, answer that the mandate reference is in the PDF, and follow the story."

The client calls `list_comments`, `add_comment`, then `follow_story`. The comment is posted under your name,
and the followers get an email.

## Keep the client's rights narrow

- Give each client its own token, with the MCP scope only and the shortest expiry that fits.
- For a client that only reads, set the token's **Access** to **Read only** and limit it to the projects it needs.
- Revoke the token in **Settings → My account → Access tokens** when you stop using the client.

The full tool list is on the [MCP server](/en/api/mcp/) page. More requests are in
[MCP workflows](/en/integrations/mcp-workflows/).
