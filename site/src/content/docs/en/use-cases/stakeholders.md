---
title: Stakeholders following progress
description: Give people outside the team read access to a private project and let them follow stories by email.
---

Hannah works in finance. She needs to know when SEPA payments ship, without changing the plan.

## Give read access

On a private project, the Scrum Master opens the **Members** tab, adds Hannah and gives her the **Stakeholder**
role. For someone who has no Kanop account yet, invite their email address under **Invitations** instead: they create
their account from the link and get the role, see [Invitations](/en/user-guide/projects-and-roles/#invitations).
A public project has no stakeholders: every signed-in user can already read it.

![Members of Payments with their roles](../../../../assets/screenshots/en/light/members.png)

A stakeholder sees the backlog, the releases, the task board and the charts, and can:

- suggest stories, which land in the sandbox for the Product Owner;
- comment on stories, tasks and features;
- follow stories.

A stakeholder cannot plan, estimate or change tasks, whether from the web interface, the REST API or the MCP
server.

## Follow a story

Hannah opens "Pay by SEPA transfer" and clicks the star in the header. The number next to it counts the
followers; hover it to see who they are. You also follow a story you create or comment on.

![Story details with the follow star in the header](../../../../assets/screenshots/en/light/story-drawer.png)

She asks her question under **Comments**, and the Product Owner and the developer answer in the same thread.

![Comments on the story](../../../../assets/screenshots/en/light/story-comments.png)

## E-mails

Followers get an email when someone comments on the story or edits a comment, and when the story changes
state, for example when it is accepted, planned or done. Changes made together are grouped: closing a sprint
sends one email per follower, not one per story. The email is in the language the follower last chose in
Kanop.

Hannah can turn emails off in **Settings → Notifications** and keep following her stories.

![Notifications settings page](../../../../assets/screenshots/en/light/notifications.png)

Emails need a mail server set up by the administrator, see [Mail](/en/administration/mail/).
