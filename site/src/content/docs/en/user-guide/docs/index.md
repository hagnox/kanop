---
title: Documentation pages
description: "Keep the documentation of a project as a tree of Markdown pages, next to its backlog."
---

The **Docs** tab of a project, Scrum or Kanban, holds the pages the team wants to keep next to its backlog:
specifications, decisions, guides. A page has a title, a Markdown body and a reference such as `PAY-D4`. It can
have sub-pages, at any depth.

![Docs tab: the page tree on the left, the open page, and its sections on the right](../../../../../assets/screenshots/en/light/docs.png)

The tab opens on the first page of the tree. Documentation that belongs to no project, such as a handbook shared by
several teams, goes in a [documentation space](/en/user-guide/docs/spaces/).

## Find your way in the tree

The tree on the left lists the top-level pages. The arrow in front of a page shows or hides its sub-pages, and
Kanop remembers what you unfolded, per project, in this browser. On a narrow screen, the **Pages** button brings the
tree back in a side panel.

A page with two sections or more lists its `##` and `###` headings under **On this page**, on the right, and marks the
one you are reading. Clicking a heading scrolls to it and puts its anchor in the address, such as
`.../docs/12#install`: send that address and it opens on the same section. On a narrow screen the list is behind the
**On this page** button.

To reach a page from anywhere, type its reference (`PAY-D4`) or words of its title or text in the
[search field](/en/user-guide/details/#search) of the top bar. It searches every project you can read.

## Who can write

The Product Owner, the Scrum Master and the team members create, edit, move and delete pages. Stakeholders and
readers of a public project only read them. In an archived project the pages are read only, except for
administrators.

## Create, rename, move and delete

| Action | How |
| --- | --- |
| New top-level page | **New page**, at the top right; **Create the first page** in a project without pages |
| New sub-page | **New sub-page** in the menu of the page (the three dots on its row) |
| Rename | **Rename** in the menu of the page. The new title is saved as a new version of the page. |
| Move | Drag the page in the tree, or **Move to...** in its menu |
| Delete | **Delete** in the menu of the page, then confirm |

While you drag a page, a line above or below a row puts it before or after that page, and a highlighted row puts it
inside, as its last sub-page. A page cannot go inside one of its own sub-pages. **Move to...** does the same from the
keyboard: pick the **Parent page**, or **Top level**, and the **Position**.

Deleting a page also deletes its sub-pages, with their history, comments and attachments. The confirmation says how
many sub-pages go with it. There is no trash: a deleted page cannot be restored.

A project holds up to 2,000 pages, a number the administrator can change. Once it is reached, **New page** says so;
delete the pages you no longer need to make room.

The tree follows the other members' changes without a reload, see [Live updates](/en/user-guide/live-updates/).

## API, MCP and CLI

Scripts and MCP clients work on pages with the same permissions as in the browser:

| Action | REST | MCP tool | CLI |
| --- | --- | --- | --- |
| List the pages | `GET /api/v1/projects/{id}/docs/pages` | `list_doc_pages` | `kanop doc-page list` |
| Create | `POST .../docs/pages` | `create_doc_page` | `kanop doc-page create` |
| Rename or edit | `PUT .../docs/pages/{pageId}` | `update_doc_page` | `kanop doc-page update` |
| Move | `POST .../docs/pages/{pageId}/move` | `move_doc_page` | `kanop doc-page move` |
| Delete | `DELETE .../docs/pages/{pageId}` | `delete_doc_page` | `kanop doc-page delete` |

See [REST API](/en/api/rest/), [MCP server](/en/api/mcp/) and [CLI](/en/api/cli/).
