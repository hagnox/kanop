---
title: Users
description: Create, edit, disable and enable the accounts of a Kanop instance, set their passwords and choose the administrators.
---

Administrators manage the accounts in **Settings → Instance → Users**. Each row gives the username, the name,
the email, the state and the last sign-in. A shield marks an administrator, **No password** an account that has
none yet, and **Pending** a self-registered account whose activation link was not followed yet.

![Users page: the search field, the State filter and the New user button above the table of accounts, each row with its state, last sign-in, edit button and menu](../../../../assets/screenshots/en/light/admin-users.png)

The search field looks in the username, the name and the email, from 2 characters on. The **State** filter
keeps the enabled, disabled or pending accounts. Both apply together.

## Create and edit an account

**New user** asks for a username, a first and last name, an email and, optionally, a password. The account can
sign in at once: it does not wait for an activation email like a self-registered one. Without a password, the
user signs in after a [password reset](/en/user-guide/account/), through
[single sign-on](/en/administration/sso/), or once you set one.

The pencil of a row changes the username, the names and the email.

## Row menu

The "..." button of a row opens its menu:

- **Set password**: choose a new password. The account's access tokens are revoked and its open sessions end.
- **Disable**: the user can no longer sign in. Their sessions end, their access tokens are revoked and the
  authorizations given to OAuth clients are removed. Their project memberships stay.
- **Enable**: the user can sign in again. Tokens and authorizations removed when the account was disabled stay
  removed.
- **Activate**, on a pending account: the account can sign in at once, and the activation links already sent stop
  working. The user never confirmed the address, so do it only when you know the address is theirs, for
  example when the activation email went astray.
- **Make administrator**, or **Remove administrator right**: see [Administrators](#administrators).

You cannot disable your own account or an administrator. Remove the administrator right first.

## Administrators

An administrator has every right in Kanop: all teams and projects, the users and the instance settings. The
first one is the bootstrap account (`KANOP_ADMIN_USERNAME`, see
[Configuration](/en/administration/configuration/)). Any administrator then gives or removes the right from
the row menu, after a confirmation. Accounts that sign in through [single sign-on](/en/administration/sso/)
get it the same way.

The change applies at once. The user's browser sessions end, so the next sign-in carries the new right; their
personal access tokens and OAuth access follow it on their next call. The other administrators receive an
email naming who changed whose right, if [mail](/en/administration/mail/) is set up.

A few rules keep the instance manageable:

- Only an account that can sign in gets the right: the menu does not offer it on a disabled or pending
  account.
- The last enabled administrator keeps the right. Make another account administrator first.
- You can remove your own right while another administrator is left. You are signed out at once.
- A user that scripts run as must not be an administrator: their scripts stop running once the right is
  given, see [Execution identity](/en/integrations/scripting/#execution-identity).

A sign-in under way at the very moment the right is removed can still open a session with the old right. This
is a known limit, and disabling an account has the same one.

## Pending accounts

A self-registered account waits for the link sent to its address. Until then it cannot sign in, the user
search does not find it, even by its exact username, and it cannot join a team or a project.

A pending account still waiting 30 days after its registration is deleted, which frees its username and
address. An account that was already given a place in a team or a project is kept. The delay is set by
`kanop.auth.email-verification.pending-account-ttl`, see
[Registration](/en/administration/configuration/#registration).

## Memberships managed outside Kanop

Two sources can give people their roles in projects and teams instead of the Members tab:

- a [membership mapping](/en/use-cases/entitlement-reconciliation/) of scripting, which reads an identity
  provider or another system at sign-in or on a schedule. Its members show **Managed by** and the mapping name;
- the [provisioning](/en/administration/provisioning/) of your directory through SCIM. Its members show
  **Managed by scim**.

Nobody changes or removes these memberships by hand, from the web application, the REST API or the MCP tools:
change them at their source. Deleting the mapping file turns its memberships into ordinary ones.

## API, MCP and command line

The REST API offers the same operations to administrators:

| Operation | Request |
| --- | --- |
| List and search | `GET /api/v1/admin/users?query=&state=ALL&page=0&size=20` (`state`: `ALL`, `ENABLED`, `DISABLED`, `PENDING`) |
| Create | `POST /api/v1/admin/users` |
| Edit | `PUT /api/v1/admin/users/{id}` |
| Disable or enable | `PUT /api/v1/admin/users/{id}/enabled` with `{"enabled": false}` |
| Give or remove the administrator right | `PUT /api/v1/admin/users/{id}/admin` with `{"admin": true}` |
| Activate a pending account | `POST /api/v1/admin/users/{id}/activation` |
| Set the password | `PUT /api/v1/admin/users/{id}/password` with `{"password": "..."}` |

Each account in the answer has `registrationPending`. Removing the last administrator answers
`LAST_ADMINISTRATOR`, and giving the right to an account that cannot sign in `ACCOUNT_NOT_ACTIVE`.

The [MCP server](/en/api/mcp/) has the same tools, `activate_user` and `set_user_admin` included, and so has
the [command-line client](/en/api/cli/), for example `kanop user set-admin --user <id> --admin` (or
`--no-admin`). They never set a password, so `create_user` makes an account without one.

Each change of the administrator right is also written to the application log with the ids of the user and of
the administrator.
