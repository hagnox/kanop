---
title: Tokens
description: Signing key, personal access tokens and the OAuth client used by MCP clients.
---

Kanop issues two kinds of tokens. Personal access tokens are created by each user and serve scripts, the
command line and MCP clients. OAuth access tokens are given to MCP clients that sign the user in through their
browser. Kanop signs both with the key of `KANOP_JWT_KEYSTORE` (PKCS#12, alias `kanop`).

## Signing key and issuer

| Variable | Required | Use |
| --- | --- | --- |
| `KANOP_JWT_KEYSTORE` | yes | PKCS#12 keystore holding the signing key under the alias `kanop`, for example `file:/run/kanop/kanop.p12` |
| `KANOP_JWT_KEYSTORE_PASSWORD` | with the keystore | password of the keystore |
| `KANOP_ISSUER` | no | issuer written in the tokens; defaults to `KANOP_PUBLIC_URL` |
| `KANOP_OAUTH_REDIRECT_URIS` | for MCP clients that use OAuth | callback addresses of the `kanop-mcp` client, see [below](#oauth-client-for-mcp-clients) |

Without a keystore, Kanop refuses to start. Only for development, outside the `prod` profile,
`KANOP_JWT_ALLOW_GENERATED_KEY=true` makes it generate a key in memory, lost at every restart. All the variables
are listed in [Configuration](/en/administration/configuration/).

:::caution
Keep the keystore across restarts and across instances: a new key invalidates every token in circulation.
Whoever holds the keystore and its password can sign tokens for any user, so store both with your other
secrets.
:::

The issuer never comes from the request, and the discovery documents always show it, so `KANOP_PUBLIC_URL` must
be the address OAuth clients use.

## Where each token works

A token reaches an endpoint only through its scope:

| Token | `/mcp` | `/api/v1` | `/scim/v2` |
| --- | --- | --- | --- |
| Personal access token with `kanop.mcp` | yes | no | no |
| Personal access token with `kanop.api` | no | yes | no |
| Personal access token with `kanop.scim` | no | no | yes |
| OAuth access token of the `kanop-mcp` client | yes | no | no |
| ID token | no | no | no |

A token with both `kanop.mcp` and `kanop.api` works on both. The `kanop-mcp` client, the only OAuth client Kanop
ships, is granted `openid`, `profile` and `kanop.mcp`, never `kanop.api`. The SCIM server refuses every token
without `kanop.scim`, see [Provisioning](/en/administration/provisioning/).

A token opens no session, and some actions need one. A token cannot create tokens, change the account email,
or link or unlink an identity: those are done in the browser.

Administrators can turn personal access tokens or the MCP server off for the whole instance, see
[Access](/en/administration/access/).

## Personal access tokens

Users create their tokens on the **Access tokens** page of their settings, see
[Your account](/en/user-guide/account/#access-tokens). Each token has a name, an expiry and one or more
scopes:

| Scope | Gives access to |
| --- | --- |
| `kanop.mcp` | the MCP endpoint `/mcp` |
| `kanop.api` | the REST API under `/api/v1` and the command line |
| `kanop.scim` | the SCIM server `/scim/v2`, for a directory that provisions the accounts; administrators only |

![Access tokens page listing two active tokens, one for the REST API and one for MCP](../../../../assets/screenshots/en/light/access-tokens.png)

The token is shown once, when it is created: Kanop does not keep it and cannot show it again.

| Limit | Value |
| --- | --- |
| Expiry | required, 30 days by default, 365 days at most |
| Active tokens per user | 20 |
| Name | 100 characters |
| Projects per token | 100 |

### Access level and projects

A token can do less than its owner. When creating it, **Access** and **Projects** narrow what it can do:

- **Access**: **Read and write**, the default, or **Read only**. A read-only token reads what its owner can read
  and is refused every change.
- **Projects**: all your projects, the default, or a list of them. A project outside the list behaves as if it
  did not exist. A token limited to projects cannot create a project or a team.

![Token creation dialog with the read-only access and one project chosen](../../../../assets/screenshots/en/light/token-create.png)

These limits never add rights: in each project, the token has only its owner's roles. A token with all
projects also reaches the projects its owner joins later.

The **Limits** line of each token in the list shows its access and its projects, archived ones marked. A
project the owner can no longer read drops out of the list. When none is left, the line says **No project left**
and the token reaches nothing.

A `kanop.scim` token works on accounts, not projects: it always reads and writes, cannot be limited to
projects, and its **Limits** line says **Accounts (SCIM)**. OAuth access tokens read and write on all the owner's
projects.

### When a token stops working

A personal access token stops working when it expires, when its owner revokes it, when the owner's password
is changed or reset, or when an administrator disables the account. Personal access tokens are stored in the
database and survive restarts.

An administrator can also revoke all the tokens of a user:

```bash
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  https://kanop.example.org/api/v1/users/42/tokens
```

The MCP tool `revoke_user_tokens` does the same for an administrator. A client can revoke the very token it
calls with, for example to log out: `kanop logout` does it, and so does the MCP tool `revoke_current_token`,
which works whatever the limits of the token. The user's other tokens are kept.

`GET /api/v1/me/tokens/current` and the MCP tool `get_current_token` return the limits of the token that makes
the call.

## OAuth client for MCP clients

MCP clients that support OAuth use the public client `kanop-mcp`, with the authorization code flow and PKCE
and the scopes `openid profile kanop.mcp`. List the callback address of each client in
`KANOP_OAUTH_REDIRECT_URIS`, separated by commas, and restart Kanop. The variable replaces the default, so keep
`http://127.0.0.1:6274/oauth/callback` in the list if people also use the MCP Inspector:

```properties
KANOP_OAUTH_REDIRECT_URIS=http://127.0.0.1:6274/oauth/callback,https://client.example.org/oauth/callback
```

The discovery documents are served under `/.well-known/`.

An OAuth access token lasts 15 minutes. Kanop issues no refresh token, since every client is public: when the
token expires, the client authorizes again, without asking the user while their browser session lasts.

Kanop keeps the list of OAuth authorizations in memory and checks every token against it. Changing or
resetting a password, or disabling the account, removes the user's authorizations at once, and enabling the
account again brings none back. After a restart the list is empty, so every OAuth client authorizes again.
