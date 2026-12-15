---
title: Your account
description: Profile, settings (display, notifications, security, access tokens, forge accounts), and where the teams, projects and instance settings are.
---

Your avatar, at the top right, opens the user menu: [**My tasks**](/en/user-guide/my-tasks/), **Profile**,
**Settings**, **Source code** and **Sign out**. **Profile** is how the other members see you. **Settings** holds the rest of your account, the teams and
projects you manage and, for administrators, the instance.

**Source code** opens, in a new tab, the source code of the Kanop version your server runs. Kanop is free
software under the [GNU Affero General Public License v3.0](https://www.gnu.org/licenses/agpl-3.0.html), and
section 13 of that licence gives every user of an instance the right to get its source. By default the link opens
the tag of the version in the [public repository](https://github.com/hagnox/kanop); an administrator who runs a
modified Kanop points it to the modified code with `KANOP_SOURCE_CODE_URL`, see
[Configuration](/en/administration/configuration/).

## Create an account

When self-registration is on, **Create an account** on the sign-in page asks for a username, your names, an email
and a password. Kanop then mails a link to that address: follow it to activate the account before you sign in.
The link works once, for 24 hours by default. If it does not arrive, **Send the link again** on the confirmation,
or **Activation e-mail not received?** on the sign-in page, mails a new one. An account still not activated 30
days after registering (by default) is deleted, and you register again.

The link of an [invitation](/en/user-guide/projects-and-roles/#invitations) opens the same page with the
invited address filled in, even when self-registration is off. That account is active at once, unless the link
was handed over by hand because the server sends no email: an administrator then activates it.

## Profile

**Profile** holds your first name, last name, email and photo, as the other members see them.

The photo is a PNG or a JPEG of 2 MB and 4096 × 4096 pixels at most, 4 megapixels for a progressive JPEG.
Kanop scales it down and drops its metadata. WebP is refused. From the command line:
`kanop my-photo set --content @base64:avatar.jpg` (see [Command line](/en/api/cli/)).

Changing your email asks for your current password, and the new address only applies once you confirm it.
Kanop mails a link to the new address and keeps using the current one, for sign-in, password resets and
notifications, until you follow the link. The link works once, for 24 hours by default. Kanop also warns the
current address of the request, and again once the change is done, so you learn of a change you did not ask
for.

Until you confirm, the profile shows the waiting address with **Send the link again**, three times an hour at most,
and **Cancel the change**. Asking for another address replaces the waiting one, and the earlier links stop
working.

A wrong password here counts as a failed sign-in: after 5 failures from the same address, the next password
checks from it wait a minute, then longer after each new failure. Your tokens and single sign-on keep working.

An account that signs in through single sign-on only has no password and shows its email read only: ask an
administrator to change it. An administrator's change applies at once and replaces a change you asked for. The
email is changed in the browser only, never with a token or the MCP tools.

## Settings

The **Settings** sidebar is grouped by scope, and each group shows only to the users it concerns:

- **My account**: **Display**, **Notifications**, **Security**, **Access tokens** and **Forge accounts**, for
  everyone.
- **Teams**: **My teams**, with the teams you own or are Scrum Master of (every team for an administrator) and
  **New team**. See [Projects, teams and roles](/en/user-guide/projects-and-roles/#teams).
- **Projects**: **Projects I manage**, with the projects where you are Product Owner or Scrum Master and a
  **Settings** button for each. The settings themselves stay inside the project.
- **Instance**: **Access**, **Users**, **Branding**, **Tags**, **Audit log**, **Provisioning** and
  **Assistant**, and **Scripting** when [scripting](/en/integrations/scripting/) is enabled. Administrators only.

The sidebar folds like the [project sidebar](/en/user-guide/projects-and-roles/#navigation).

## Display

Choose the **Theme** (System, Light or Dark) and the **Language** (System, English or French) of Kanop in this
browser. With
System, Kanop follows the browser's language when it is French or English, and English otherwise. The sign-in
page has its own language switch.

Emails are written in the language you last used in Kanop.

![Display page with the theme and the language set to System](../../../../assets/screenshots/en/light/preferences.png)

## Notifications

**Email me about stories I follow** turns the story emails on or off. See
[Following stories](/en/user-guide/notifications/).

## Security

This page holds your password and the external identities you sign in with.

### Password

Change your password with the current one. Kanop then:

- revokes your access tokens;
- signs out your other browser sessions, and gives this one a new session cookie, so a copy of the old one no
  longer works;
- ends the access of your OAuth clients, such as an MCP client connected with OAuth, which must authorize
  again.

**Forgot password?** on the sign-in page mails a reset link. A reset does the same and also signs out the session
that followed the link. When an administrator sets your password, your tokens, all your sessions and your
OAuth clients' access end.

### Linked accounts

This section lists the external identities, OIDC or SAML2, you can sign in with. **Link** followed by the
provider's name sends you to the identity provider, and the
identity you sign in with there is linked to your Kanop account. **Unlink** asks for a confirmation. Both need a
browser session, never a token. See [Single sign-on](/en/administration/sso/).

## Access tokens

Personal access tokens let scripts, the [command line client](/en/api/cli/) and MCP clients act as you. Create
them in the browser: a token cannot create another token. See [Tokens](/en/administration/tokens/#personal-access-tokens).

When an administrator turns personal access tokens off on the [Access](/en/administration/access/) page, you
cannot create one and your tokens are suspended. They come back once access is on again, and you can still
revoke them meanwhile. When the MCP server is off, the MCP client setup is hidden and the MCP scope is shown as
unavailable.

## Forge accounts

Pull requests on GitHub, Gitea, Forgejo and Bitbucket, and branches pushed without a commit of yours, carry no
email Kanop can trust: it can only attribute them to you through your forge account. On Gitea, Forgejo and
Bitbucket the same goes for commits.

For each forge connection of your projects, enter your login and choose **Link**: a GitHub, Gitea or Forgejo
login, or a GitLab username. Kanop looks it up on the forge and keeps the forge's account id, so a renamed
login still matches and a login someone else takes later does not.

Bitbucket Cloud cannot find an account by its username: enter your Atlassian account ID instead, the
`account_id` that `GET https://api.bitbucket.org/2.0/user` returns, such as `557058:1a2b3c4d-...`. Kanop then
shows your Bitbucket nickname.

A linked account waits until the Product Owner or the Scrum Master confirms it on the project's **Code** page (see
[Member accounts](/en/user-guide/repositories/#member-accounts)); until then, links from it stay unverified.
**Change** replaces the login, and a different account must be confirmed again. **Unlink** asks for a
confirmation.
Links already attributed to you keep you as author.

![Forge accounts page with a confirmed GitHub login and a GitLab connection without account](../../../../assets/screenshots/en/light/forge-accounts.png)
