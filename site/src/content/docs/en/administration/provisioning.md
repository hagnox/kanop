---
title: Provisioning
description: Let Microsoft Entra ID or Okta create, update and disable Kanop accounts and keep teams in line with directory groups over SCIM 2.0.
---

With provisioning, your directory manages the Kanop accounts. Microsoft Entra ID, Okta or another SCIM 2.0
directory creates an account for each person you assign to Kanop, keeps their name and email up to date,
disables the account when they leave, and keeps teams in line with its groups.

Before you start, check that:

- the directory can reach `/scim/v2` on Kanop's public address: if your reverse proxy or firewall only lets some
  paths through, add this one, from the directory's addresses;
- an administrator account can create the token and own it for as long as provisioning runs.

Administrators find the SCIM address and the set-up steps in **Settings → Instance → Provisioning**.

![Provisioning page: the SCIM address with its copy button, the bearer token authentication, the token steps and the user name mapping for Entra ID and Okta](../../../../assets/screenshots/en/light/admin-provisioning.png)

## What the directory can do

| Directory action | In Kanop |
| --- | --- |
| Create a user | an active account without password; the user signs in after a [password reset](/en/user-guide/account/) |
| Update a user | the user name, first and last name and email follow the directory |
| Disable a user | the account is disabled: its sessions end and its access tokens are revoked |
| Enable a user again | the account is enabled; tokens revoked before stay revoked |
| Delete a user | the account is disabled, never deleted, so its stories, tasks and comments keep their author |
| Create a group | a team of the same name |
| Add or remove group members | team members with the Team Member role are added or removed |
| Rename a group | the team is renamed |
| Delete a group | the team is deleted, unless it has projects: Kanop then refuses |

Kanop never sets a password from the directory.

## The token

The directory calls Kanop with a personal access token that has the `kanop.scim` scope:

1. Sign in as an administrator and open **Settings → My account → Access tokens**.
2. Create a token, untick `kanop.mcp` and tick `kanop.scim`. Only administrators see that scope.
3. Choose its expiry, 365 days at most, then copy the token for the directory set-up below.

:::caution
Requests run as the owner of the token, so that account must stay an enabled administrator. If it is disabled
or loses the right, the token stops working and the directory reports errors. Renew the token before it
expires and paste the new one in the directory.
:::

A `kanop.scim` token only reaches the SCIM server, which refuses every other token. See
[Tokens](/en/administration/tokens/).

## User names

Kanop user names hold letters, digits, `.`, `_` and `-`, and no `@`. Directories send an email address as
the user name by default, and Kanop refuses it with a message that says to map the user's nickname instead.
Map `userName` as shown below for each directory.

A user name already taken, or an email or directory id that belongs to another account, is refused too.

## Existing accounts

The directory manages the accounts it created. It takes over an account made in Kanop, found by its user name,
only while that account is enabled and has the same email address in both places. It never changes an
administrator account, and never enables again a disabled account it did not create. When a take-over is
refused, the directory reports the error: make the email addresses match in Kanop or in the directory.

## Groups and teams

A group becomes a team of the same name. The administrator who owns the token owns the team and is its Scrum
Master, and the members of the group are members of the team with the Team Member role. Give them other roles
in the team's projects as usual: the Product Owner and Stakeholder roles stay per project.

Only the teams created by the directory are groups. The directory never sees, renames or deletes a team made in
Kanop, and a group named like an existing team is refused.

On the team page, members added by the directory are marked **Managed by scim**: team managers cannot remove them
or change their role, the directory does. Members added by hand stay as they are; if the directory adds one of
them, it takes the member over with their role. Once no active token holds the `kanop.scim` scope, for
example after you revoke the directory's token, these members become ordinary members that team managers
can change. A token counts until it is revoked or expires, also when its owner is no longer an administrator.

The directory adds a user to a group by the id of the Kanop account, so the user must be provisioned first:
assign the people to Kanop, not only the groups. A disabled account is not added to a group.

## Microsoft Entra ID

1. In the Microsoft Entra admin center, open **Enterprise applications → New application → Create your own
   application**, and choose the application you don't find in the gallery. Name it Kanop.
2. Open **Provisioning**, set **Provisioning Mode** to **Automatic** and, under **Admin Credentials**, set:
   - **Tenant URL**: the SCIM address of the Provisioning page, such as `https://kanop.example.com/scim/v2`;
   - **Secret Token**: the `kanop.scim` token.

   **Test Connection** must succeed. Save.
3. Open **Mappings → Provision Microsoft Entra ID Users**. Edit the `userName` row and set its source attribute
   to `mailNickname`. Keep `active`, `emails[type eq "work"].value`, `name.givenName`, `name.familyName` and
   `externalId`; Kanop ignores the other rows, which can stay. To provision teams, keep
   **Provision Microsoft Entra ID Groups** enabled with its default mappings (`displayName`, `members`,
   `externalId`); otherwise set it to **No**.
4. In **Users and groups**, assign the people who use Kanop and the groups to turn into teams. Keep **Scope** on
   **Sync only assigned users and groups**. Entra ID also provisions the members of an assigned group as users.
5. Set **Provisioning Status** to **On** and save. Entra ID runs a cycle about every 40 minutes;
   **Provision on demand** creates one user at once to check the set-up.

When someone is unassigned or disabled in Entra ID, the next cycle disables the Kanop account. When the user is
deleted, Entra ID sends the delete after its soft-delete period, and Kanop disables the account too.

## Okta

1. In the Okta Admin Console, open the Kanop app integration, or create one, for example for the
   [OIDC or SAML2 sign-in](/en/administration/sso/). In **General → App Settings → Edit**, set
   **Provisioning** to **SCIM** and save.
2. Open **Provisioning → Integration → Edit**, and set:
   - **SCIM connector base URL**: the SCIM address of the Provisioning page;
   - **Unique identifier field for users**: `userName`;
   - **Supported provisioning actions**: **Import New Users and Profile Updates**, **Push New Users**,
     **Push Profile Updates**, and **Push Groups** to provision teams;
   - **Authentication Mode**: **HTTP Header**, with the `kanop.scim` token as Bearer.

   **Test Connector Configuration** must succeed. Save.
3. In **Provisioning → To App → Edit**, enable **Create Users**, **Update User Attributes** and
   **Deactivate Users**. Leave **Sync Password** off: Kanop ignores passwords.
4. In **Sign On → Credentials Details**, set **Application username format** to **Okta username prefix**:
   `jane.doe` for `jane.doe@example.com`.
5. In **Assignments**, assign the people or groups who use Kanop.
6. To provision teams, open **Push Groups**, choose the groups by name or by rule, and push them. Okta creates
   the team, then keeps its name and members in line. Unlinking a pushed group with
   **Delete the group in the target app** deletes the team if it has no projects.

Deactivating or unassigning a user in Okta disables the Kanop account; reactivating the user enables it again.

## Signing in

A provisioned account has no password and no linked identity. The user sets a password with
**Forgot password?** on the sign-in page. To use single sign-on, they then link their identity under
[Linked accounts](/en/user-guide/account/#linked-accounts). Single sign-on alone never opens a provisioned
account: Kanop links an identity to an account only at the user's request, never by email.

## SCIM reference

Kanop keeps `userName`, `externalId`, `name.givenName`, `name.familyName`, `active` and one email: the
primary one, else the work one, else the first. It accepts and ignores the other attributes, the enterprise
extension and passwords.

The resources are `/Users`, `/Groups`, `/ServiceProviderConfig`, `/ResourceTypes` and `/Schemas`, under
`/scim/v2`:

- `/Users` filters on `userName eq "…"` (case-insensitive) and `externalId eq "…"` (exact);
- `/Groups` filters on `displayName eq "…"` (case-insensitive) and `externalId eq "…"` (exact), and takes
  `excludedAttributes=members`;
- both take `startIndex` and `count`, 200 at most;
- patches use the `add`, `replace` and `remove` operations, with or without a path.

Bulk operations, sorting, ETags and password changes are not supported. A user name, email, directory id or
group name already taken answers 409 with the SCIM type `uniqueness`, and deleting a group that still has
projects answers 409. A refused take-over answers 403, a user name with `@` answers 400.
