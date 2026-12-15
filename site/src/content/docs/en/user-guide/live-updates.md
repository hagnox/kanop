---
title: Live updates
description: What changes on screen without a reload, how several tabs share one connection, and the notice when someone else changes what you are editing.
---

Kanop shows other people's changes while you work, without a reload. A change made in the browser, through the
REST API, the MCP server or the command line appears for everyone who can read the project, including people
who only read a public project.

## What updates

- The task board, the Kanban board and the planning: stories and tasks move, appear and disappear, and sprints,
  releases, features and board columns follow.
- The backlog and the **Features** tab.
- The details panel of a story, a task or a feature, with its comments, acceptance tests, tasks and history.
- The **Members** tab, the project name, the sidebar and the notifications bell.

While you drag a card, incoming changes wait until you drop it, so the card lands where you let it go.

Some screens are read when you open them and do not follow changes: the reports, the **Development** tab, the
followers of a story, story templates, and the names and photos of users. Reload the page to see them change.

## When someone changes what you are editing

If someone saves a field you are editing in a details panel, a notice appears in the panel, for example
"Changed by Julien Moreau." Your edits are kept: save them over the other version, or click **Reload** to take the
other version instead. The notice reads "Changed elsewhere." when the author is not a member of the project.

A change to a field you are not editing is shown without a notice, and so is any change while you have no
unsaved edits.

Some changes close what you are looking at:

- the open item is deleted: the panel closes and a message says who deleted it;
- on the task board, the open task moves to another sprint: its panel closes;
- the project is deleted or you lose access to it: a message says so and you go back to the project list;
- your roles in the project change: a message says so, and the actions offered follow your new roles.

## Several tabs

A browser keeps one connection for all its Kanop tabs and shares the changes between them. What you change in one
tab shows in the others, and signing out in one tab signs out all of them. A tab still signed in as another user
stops receiving changes and asks you to sign in.

## Lost connection

When the connection drops, Kanop reconnects on its own and catches up on the changes made in the meantime.
After more than 10 minutes away, each screen reads its data again instead. After ten failed attempts in a row
Kanop stops trying: reload the page to connect again.

An administrator can turn live updates off, see [Configuration](/en/administration/configuration/#live-updates).
Screens then show other people's changes only when they load.
