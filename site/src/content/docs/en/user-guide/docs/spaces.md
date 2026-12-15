---
title: Documentation spaces
description: "Keep documentation that belongs to no project, such as a handbook or shared decisions, in a space with its own members."
---

A documentation space holds pages that belong to no project: an engineering handbook, onboarding guides, decisions
shared by several teams. Its pages work like those of a project's **Docs** tab, with the same tree, editor, sections,
history, attachments and comments. **Spaces**, in the top bar, lists the spaces you are a member of; an
administrator sees every space.

![Spaces: the spaces you are a member of, with your role in each](../../../../../assets/screenshots/en/light/spaces.png)

## Create a space

Administrators create spaces with **New space**. A space has a **Key** and a **Name**. The key works like a
project key: up to 10 letters and digits, at least one of them a letter, turned into capitals as you type. It
starts the references of its pages, such as `HANDBOOK-D4`. A space and a project cannot share a key, and the key cannot be changed later.

The administrator who creates the space becomes its first manager and adds the other members.

## Members and roles

Each space has its own members, outside any project or team. **Members**, in the space, opens the list.

| Role | Can |
| --- | --- |
| Reader | read the pages and comment on them |
| Writer | also create, edit, move and delete pages |
| Manager | also add and remove members, change their role, rename and delete the space |

Administrators manage every space, member or not. A space always keeps a manager: give another member the Manager
role before removing the last one or changing their role.

![Members of a space: each member's role, and the field to add a user](../../../../../assets/screenshots/en/light/space-members.png)

## Pages of a space

Opening a space opens its first page. The tree, the editor and the other page tools are described in
[Documentation pages](/en/user-guide/docs/) and the pages after it.

![A page of a space, its tree on the left](../../../../../assets/screenshots/en/light/space-docs.png)

A space has no backlog. Its pages link to other pages by reference, in the space, in another space or in a
project you can read, and a project page cites a space page the same way. [Diagrams](/en/user-guide/docs/drawio/) and
[links to code](/en/user-guide/docs/code-links/) are not offered in a space.

Managers find **Rename** and **Delete the space** in the menu next to **Members**. Deleting a space deletes all its pages, with
their history, attachments and comments.

## API, MCP and CLI

| Action | REST | MCP tool | CLI |
| --- | --- | --- | --- |
| List the spaces | `GET /api/v1/doc-spaces` | `list_doc_spaces` | `kanop doc-space list` |
| Create | `POST /api/v1/doc-spaces` | `create_doc_space` | `kanop doc-space create` |
| Rename | `PUT /api/v1/doc-spaces/{id}` | `update_doc_space` | `kanop doc-space update` |
| Delete | `DELETE /api/v1/doc-spaces/{id}` | `delete_doc_space` | `kanop doc-space delete` |
| Members | `GET /api/v1/doc-spaces/{id}/members`, `PUT` and `DELETE` on `/members/{userId}` | `list_doc_space_members`, `set_doc_space_member`, `remove_doc_space_member` | `kanop doc-space-member list\|set\|remove` |

The page tools take a space instead of a project: `spaceId` for the MCP tools, `--space` with the key or id for the
CLI, and for REST the paths of the project pages without `/docs`, under `/api/v1/doc-spaces/{id}`. A token limited
to some projects sees no space. See [REST API](/en/api/rest/), [MCP server](/en/api/mcp/) and [CLI](/en/api/cli/).
