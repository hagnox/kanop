---
title: Integrations
description: The interfaces that connect Kanop to the rest of your tooling.
---

Choose an interface for the task you want to automate or the service you want to connect.

| Interface | Typical use |
| --- | --- |
| [REST API](/en/api/rest/) | Run CI jobs, generate reports or make bulk changes with a personal access token |
| [MCP server](/en/api/mcp/) | Read or update a project from an MCP client |
| [Command line client](/en/api/cli/) | Run MCP tools from a terminal or shell script |
| [OIDC and SAML2 single sign-on](/en/integrations/identity-providers/) | Sign in with a company account |
| [Scripting extensions](/en/integrations/scripting/) | Respond to events, handle incoming webhooks or schedule jobs |

Every integration acts as a Kanop user and goes through the same permission checks as the web UI.
For an automated job, create a dedicated account such as `ci-bot` and give it the project role it needs.
For REST calls, create a token from that account. For a scripting extension, name the account in its
configuration file.

On a new instance, an administrator must enable [access](/en/administration/access/) in
**Settings → Instance → Access**. Enable personal access tokens for REST calls and the MCP server for
MCP clients using OAuth. The command line client and MCP clients using personal tokens require both settings.

For working examples, see the [curl recipes](/en/integrations/rest-recipes/) or
[MCP workflows](/en/integrations/mcp-workflows/).
