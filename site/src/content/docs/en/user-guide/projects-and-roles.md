---
title: Projects, teams and roles
description: Create a Scrum or Kanban project, give it a team, add members and understand what each role can do.
---

A project holds the backlog, the plan, the boards and the docs of one product, and the team that works on it.
Every signed-in user can create one, unless the administrator keeps project creation to administrators. To try
Kanop on ready-made data first, create the sample project Peetic, see
[Getting started](/en/getting-started/#sample-project).

## Create a project

1. On the **Projects** page, select **New project**. While you have no project yet, the same button is also in
   the middle of the page, next to **Create a sample project** and **Import**.
2. Enter the **Key** and the **Name**. The key is 1 to 10 capital letters or digits, such as `SHOP`, and must be
   unused on the instance. Choose it with care: it cannot change once the project exists, because it prefixes
   every story reference and every page address.
3. Check the other fields. Each has a default that suits a first project:

   | Field | Default |
   | --- | --- |
   | Start date | today |
   | Planning poker | Fibonacci, see [Planning poker](#planning-poker) |
   | Project type | Scrum, see [Project type](#project-type) |
   | Team | a new team named after the project, see [Teams](#teams) |
   | Private project | on: only the members read the project |

4. Select **Create project**. Kanop opens the empty backlog of the new project.

As project owner, you are both Product Owner and Scrum Master. If Kanop reports "Only administrators can
create projects", ask an administrator to create the project for you.

To prepare your first Scrum sprint, follow these steps.

1. On the [Backlog](/en/user-guide/backlog/) tab, select **New story** to write the first stories.
   Accept them and estimate their effort.
2. In [Releases](/en/user-guide/planning/), create a release and its sprints. Drag the estimated stories
   into the first sprint.
3. Add the team on the [Members](#members) tab or invite them by email.
4. Create and estimate tasks together on the [Task board](/en/user-guide/board/).
5. Activate the sprint in **Releases**. The planned stories move to In progress.

In a Kanban project, the accepted stories go straight onto the [Kanban board](/en/user-guide/kanban/).

## Owner and visibility

The owner of the project's team owns the project. The owner counts as Product Owner and Scrum Master. Only the
owner or an administrator can delete the project.

A public project can be read by every signed-in user; the project list shows it under **Public projects**. A
private project can only be read by its members. Only the team owner or an administrator changes the
visibility. The other Scrum Masters see it read only and edit the rest of the settings.

## Project settings

**Project settings** has one page per section: **General**, **Preferences**, **Team**, **Board columns**
(**Kanban columns** in a Kanban project), **Templates**,
[Notes templates](/en/user-guide/release-notes/#notes-templates) in a Scrum project,
[Actors](/en/user-guide/actors/), [Tags](/en/user-guide/tags/) for the Product Owner and the Scrum Master,
**Apps**, and **Code** for the linked repositories. Archiving and deleting the project are in the
**Danger zone** at the bottom of **General**, see [Archive or delete](#archive-or-delete). Each page has its own address, such as
`/projects/SHOP/settings/team`, so you can bookmark or share it.

## Preferences

The **Preferences** page sets how the project works. Every member can read it; the Product Owner and the Scrum
Master change it. A project that never saved its preferences uses the defaults below.

| Preference | Default | Effect |
| --- | --- | --- |
| No estimation | off | Accepting a story estimates it at 1 point, so the team does not estimate. |
| Story done with its last task | on | Finishing the last task of a story finishes the story. Off, the story stays in progress until the Product Owner marks it done. |
| Assign new tasks to their creator | off | A new task goes to the member who creates it. |
| Assign a task when it starts | on | A task started without responsible goes to the member who starts it. A task moved to Done is always assigned. |
| Urgent tasks in progress at once | 0 (no limit) | The limit applies per sprint. Starting one urgent task too many, or moving a task in progress into the urgent row, is refused. |
| Sprint length (days) | 14 days | Proposed by Generate sprints, from 1 to 60 days. |
| Time zone | the server's | Sets the day of the burndown snapshots, of "today" in the reports and of the Kanban weeks. |
| Show the urgent tasks row, Show the recurrent tasks row | on | Rows at the top of the task board. Hiding a row hides its tasks, which stay in the sprint. |

From the command line: `kanop preference get --project SHOP` and
`kanop project update-preferences --project SHOP --urgent-task-limit 2`.

## Navigation

The top bar holds **Projects**, to switch to another project, **Teams**, **Create**, for a story or an urgent task
of the running sprint, the search, the notifications and your menu. Switching project keeps you on the same page when
the other project has it.

Inside a project, the sidebar on the left lists the pages you may open: the Planning entries (Releases,
Backlog, Features, Task board or Kanban, Reports, and Retrospective when its app is on), the Development
entries (Code, Docs, Apps), then Members and Project settings. Each page has a dark bar on top with its views,
filters and main button. Dragging a card up onto that bar scrolls the page.

The button at the bottom of the sidebar, or `[` outside a text field, folds it to a rail of icons. Kanop
remembers the choice for your account. On a narrow window the sidebar starts folded, and on a phone it opens
over the page from the menu button of the top bar.

Page addresses name the project by its key, such as `/projects/SHOP/backlog`. Older links that hold the
project's number still open the right page.

From the keyboard, the first Tab of a page shows **Skip to content**, which jumps past the top bar and the
sidebar.

**Settings**, in your user menu, has the same kind of sidebar: see [Your account](/en/user-guide/account/).

![Backlog with the sidebar folded to its rail](../../../../assets/screenshots/en/light/sidebar-rail.png)

## Project type

**New project** asks how the team works:

| Type | How the team works | Sidebar entries |
| --- | --- | --- |
| Scrum (default) | Releases and sprints: stories are planned into sprints and followed on a task board. | Releases, Backlog, Features, Task board, Reports, Retrospective when its app is on, Code, Docs, Apps, Members, Project settings |
| Kanban | Continuous flow: stories move across the columns of the [Kanban board](/en/user-guide/kanban/), with no sprint or release. | Backlog, Features, Kanban, Reports, Code, Docs, Apps, Members, Project settings |

The backlog, the sandbox, features, tags, comments, followers, history, story templates and tasks work in both
types. In a Kanban project a task belongs to its story and moves from To do to In progress to Done in the
story's Tasks tab.

The Scrum Master can change the type on the **General** page of Project settings, after a confirmation.
Nothing is deleted: sprints, releases, tasks and
Kanban data are kept, only hidden while the project has the other type. A link to a hidden page opens the
backlog, and the API, the MCP tools and the command line refuse the operations of the other type.

## Teams

A team groups the Scrum Masters and team members of one or more projects. A project has exactly one team, and
a team keeps the same people in all its projects.

**New project** offers **New team**, named after the project, or one of the teams you own.
**Settings → My teams** lists the teams you own or are Scrum Master of, and **New team** creates one. In both cases you become the owner
and Scrum Master of the new team. Team names are unique.

A team page shows the owner, the projects and the velocity: the average of the last 3 closed sprints of its
projects. The owner and the Scrum Masters rename the team and add, change or remove its members.

Leaving a team means leaving all its projects:

- removing someone from the team removes them from every project of the team, Product Owner and Stakeholder
  roles included;
- a Scrum Master leaves with **Leave team**; a team member leaves from the **Members** tab of a project;
- the owner cannot leave or be removed. Only an administrator changes the owner. The new owner owns every
  project of the team, and the previous one stays Scrum Master.

A team with projects cannot be deleted: move its projects first. The owner moves a project to another team they own
with **Change team**, on the **Team** page of Project settings. The new team's Scrum Masters and team members
replace the old ones, Product Owners and stakeholders who are in the new team lose that project role, and
stories and tasks are kept.

The automatic planning of a sprint or a release, through the API or the MCP tools, uses the team velocity when
no velocity is given.

## Roles

Each member has one of these role sets: Product Owner, Scrum Master, Product Owner and Scrum Master, Team
member, or Stakeholder. Scrum Master and Team member are team roles, so they hold in every project of the team.
Product Owner and Stakeholder are given in one project.

| Action | Product Owner | Scrum Master | Team member | Stakeholder |
| --- | --- | --- | --- | --- |
| Read the project, backlog, plan and board | yes | yes | yes | yes |
| Suggest a story | yes | yes | yes | yes |
| Accept, rank, return stories to the sandbox | yes | | | |
| Create and edit features | yes | | | |
| Estimate stories | yes | yes | yes | |
| Plan releases and sprints, plan stories | yes | yes | | |
| Manage members, archive the project | | yes | | |
| Export the project | yes | yes | | |
| Create, take and update tasks | yes | yes | yes | |
| Release a task held by another member | yes | yes | | |
| Move stories on the Kanban board | yes | yes | yes | |
| Edit the board columns | | yes | | |
| Edit story templates and repository settings | yes | yes | | |
| Edit notes templates | yes | yes | | |
| Generate release and sprint notes | yes | yes | yes | yes |

A Product Owner who becomes a plain team member loses Product Owner in the team's projects, and a stakeholder
who joins the team stops being a stakeholder. Stakeholders exist only on private projects: making a project
public removes them, and they do not come back if it turns private again.

## Members

The **Members** tab of a project is where you add members, change their roles and remove them. It shows each
person's team role and project roles apart. The team owner is marked **Team owner** and cannot be changed or
removed, so a
project always keeps its Scrum Master. Giving Scrum Master or Team member adds the person to the team. Any
member can leave a project; a team member then leaves the whole team.

The member search finds the people you share a team or a project with, by username, first name or last name,
from 2 characters. Anyone else is found only by their exact username. Their photo is not shown either: someone
outside your teams and projects appears with their initials.

Some members cannot be edited by hand. "Managed by" followed by a mapping name means their roles come from a
[membership mapping](/en/use-cases/entitlement-reconciliation/). "Managed by scim" means your organisation's
directory added them through [provisioning](/en/administration/provisioning/).

![Members tab: the owner as Product Owner and Scrum Master, a Scrum Master, two team members and a stakeholder](../../../../assets/screenshots/en/light/members.png)

### Invitations

To add someone who has no account, or whose account you cannot find, invite them by email under **Invitations**.
On the Members tab of a project, the Scrum Master or the team owner invites a Product Owner, or a Stakeholder
on a private project. On the page of a team, they invite a Scrum Master or a Team member, for every project of
the team.

The address receives a link to create an account with it, even when self-registration is off. The new account
is active at once and has the role. If the address already belongs to an account, its owner signs in as usual
and gets the role then. Either way, the project then appears under **My projects** on the **Projects** page.

A link works for 14 days. The list shows the pending invitations, who sent them and when they expire. Inviting
the same address again changes the role and sends a new link, and the old one stops working. **Revoke** ends an
invitation. An invitation never takes a role away: a Scrum Master invited as Team member stays Scrum Master.
Each person can send 30 invitations an hour.

When the server sends no email, Kanop shows the link with a copy button after the invitation: send it
yourself. It is shown only once; **New link** on the pending invitation makes another one. Because such a link
proves nothing about the address, the account created with it waits for an administrator to activate it.

## Archive or delete

**Archive project**, in the **Danger zone** of the **General** settings page, makes the project read-only for
everyone: nothing is lost, and the project stays in the list with an **Archived** badge. Only an administrator
can unarchive it. Archive a project that is finished but that people may still need to read.

:::danger
**Delete project** removes the project and all its data: stories, tasks, sprints, docs, comments and attached
files. It cannot be undone. [Export the project](#export) first if you may need it again. Only the team owner
or an administrator can delete a project.
:::

## Export

A Product Owner or a Scrum Master downloads the whole project with **Export the project**, on the **General**
settings page, archived projects included. The file is a zip named after the key and the day, such as
`SHOP-2026-12-06.zip`.

The zip holds `project.json` and the attached files. `project.json` has the project, its preferences,
members, tags, board columns, story templates, releases, sprints, features, stories, tasks, acceptance tests,
documentation pages, comments and attachments. People are listed once with their username, email and name,
never a password. The files of work items are under `attachments/items/` and those of documentation pages
under `attachments/docs/`.

Left out: the history of changes, the burndown history, page versions and links, planning poker rounds,
retrospectives, project apps, forge connections and personal filters. Each export is recorded in the
[audit log](/en/administration/audit-log/).

![Export card in the General settings: what the zip holds and the Export the project button](../../../../assets/screenshots/en/light/project-export.png)

From the command line, `kanop project export --project SHOP --save SHOP.zip` writes the same zip. The MCP tool
`export_project` returns it up to 32 MiB of attached files; above that, download it from the application or
from `GET /api/v1/projects/{projectId}/export`.

## Import

Anyone signed in can create a project from a Kanop export, or an [iceScrum one](#from-icescrum), with **Import**,
next to **New project** on the projects page. Kanop reads the file and shows a preview; nothing is created yet.

- The preview counts the releases, sprints, features, stories, tasks, pages and other items. A value Kanop
  cannot take, such as a name too long or a date before 1900, is listed with its place in the file and blocks
  the import until the file is fixed. So does a plan the boards could not show: a suggested story in a
  sprint, a task outside the sprint of its story, an item in a column of the other board. Warnings, such as an archived project that comes back open, do not.
- The key and name of the file are proposed. A key already used on this instance must be changed. When you
  choose another key and the file has documentation pages, the preview warns that links written in them keep
  the old key.
- The project goes to a new team named after the file's team, or to a team you own.
- Choose which Kanop user each person of the file becomes. A user with the same email is proposed when you
  already work with them, but nobody is chosen for you and no account is created. Without a user, what the
  person wrote is credited to you, and their tasks have no responsible. Attached files count toward the
  [storage each user is allowed](/en/user-guide/attachments/) of the user who gets them.

![Import preview: counts, key and name, team and the people of the file](../../../../assets/screenshots/en/light/project-import.png)

**Import the project** creates everything at once, with the numbers, ranks and creation dates of the file, and
opens the new project with you as Product Owner and Scrum Master. The import is recorded in the
[audit log](/en/administration/audit-log/) with the roles given to each member.

The file waits on the server for an hour at most; leaving the page or choosing another file drops it. Files up
to 512 MB are accepted, a limit the administrator can change (`KANOP_IMPORT_MAX_SIZE`, see
[Configuration](/en/administration/configuration/)).

From the command line, `kanop project import --content @base64:SHOP.zip --dry-run` prints the preview. Without
`--dry-run` it creates the project, with `--pkey`, `--name` and the people as
`--users '[{"fileUserId": 3, "userId": 7}]'`. The MCP tool `import_project` does the same up to 32 MiB; above
that, upload the file with `POST /api/v1/project-imports`.

### From iceScrum

Import also takes a project export of iceScrum 7 or later: the `.xml` file, or the `.zip` that holds the XML
and its `attachments/` folder. Only the zip brings the files attached to stories, tasks, features and sprints.
Exports of iceScrum R6 are refused: open the project in iceScrum 7 and export it again.

The preview shows "iceScrum export" with its version, and its warnings list what changes on the way:

- frozen stories come back suggested, stories in review come back in progress;
- link attachments, project attachments, the activity history and the burndown snapshots are left out;
- Textile in descriptions and notes stays as text, it is not turned into Markdown;
- texts longer than Kanop allows, such as a long retrospective, are cut;
- passwords, account settings and user preferences in the file are never read.

## Planning poker

The **Planning poker** field, in **New project** and on the **General** settings page, picks the scale of the
cards: Fibonacci (0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89) or Integer.
