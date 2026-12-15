---
title: Access
description: Turn personal access tokens and the MCP server on or off for the whole instance.
---

In **Settings → Instance → Access**, administrators control how scripts and external clients connect
to Kanop. Users can still sign in to the web application with either setting disabled.

![Access page: personal access tokens and the MCP server, both on, with their active token counts](../../../../assets/screenshots/en/light/access.png)

| Setting | Blocked when off | Still available |
| --- | --- | --- |
| Personal access tokens | the REST API and the command line, whatever the token, and MCP clients that use a personal token | the web application, MCP clients connected through OAuth, SCIM provisioning |
| MCP server | every MCP client, with a personal token or OAuth, and the command line, which talks to the MCP endpoint | the web application, the REST API, SCIM provisioning |

Before you turn a setting off, check the number of active tokens affected in the confirmation dialog.
Kanop keeps the tokens. Those still valid work again as soon as you turn the setting back on.

A setting is turned back on only on this page, in the browser, never with a token or an MCP client, so a
leaked token cannot reopen access. Through MCP, an administrator can inspect the settings and turn access off.

:::note
Both settings are off on a new installation. If you upgrade from a version that predates these settings,
both start on.
:::

## Forced off by the configuration

When `KANOP_FORCE_PERSONAL_TOKENS_OFF` or `KANOP_FORCE_MCP_OFF` is `true`, the switch shows a lock and the
property that forces it, and cannot be turned on here (see
[Configuration](/en/administration/configuration/#programmatic-access)). Once the property is removed and the server
restarted, the switch goes back to the state the page had before.

## What users see

While personal access tokens are off, the [Access tokens](/en/user-guide/account/#access-tokens) page of each user
says that the administrator turned them off, hides **New token**, and marks the tokens as **Suspended**; they can
still be revoked. While the MCP server is off, that page hides the MCP client setup.

Every change is recorded in the [audit log](/en/administration/audit-log/) with where it came from: the web
application, MCP or the configuration.
