---
title: Images and attachments
description: "Add images to a page, show them in its body, and the limits on their type and size."
---

A page keeps its own files in the **Attachments** section, below its body: PNG and JPEG images, and the
[draw.io diagrams](/en/user-guide/docs/drawio/) drawn from the editor. Each file is listed with its name, size and
last change. Other people's uploads and deletions show up without a reload.

![The attachments of a page below its body, with an image shown in the page](../../../../../assets/screenshots/en/light/docs-attachments.png)

## Add an image

The Product Owner, the Scrum Master and the team members add images: drop a file on the field of the **Attachments**
section, or click it and pick one. The file is sent at once. Stakeholders and readers of a public project see and
open the files, and an archived project is read only.

| Limit | Value |
| --- | --- |
| Type | PNG or JPEG, read from the file itself, not from its name |
| Size of a file | 4 MB |
| Size of an image | 4096 pixels per side at most; an image over 2048 pixels is scaled down to 2048 on its longest side |
| Files per page | 200 |
| Per project | 500 MB, shared with the [attachments](/en/user-guide/attachments/) of stories, tasks, features, releases and sprints |
| Per [space](/en/user-guide/docs/spaces/) | 500 MB of its own |
| Per user | 1 GB for the files you added, in every project and space together |

Kanop saves every image again without its metadata, such as camera, place and date. A refused file is named under
the field with the reason.

## Show an image in the page

While editing the page, **Insert** on an attachment writes `![name](attachment:12)` at the cursor, and the preview shows
the image. The text between the brackets is what screen readers read and what shows when the image is missing:
replace it with what the image shows, then save the page. **Open**, on each row, opens the file in a new tab.

A page shows only its own attachments. An image from another site is never loaded, since that would tell the site
who reads the page: a dashed frame with its alternative text stands in its place.

## Delete an attachment

**Delete** asks for confirmation, then removes the file for good. Where the page showed it, a dashed "Image not
available" frame stays: remove the Markdown from the body too. Deleting a page deletes its attachments.

## API, MCP and CLI

| Action | REST | MCP tool | CLI |
| --- | --- | --- | --- |
| List the attachments | `GET /api/v1/projects/{id}/docs/pages/{pageId}/attachments` | `list_doc_attachments` | `kanop doc-attachment list` |
| Read one | `GET .../docs/attachments/{attachmentId}/content` | `get_doc_attachment` | `kanop doc-attachment get` |
| Add a file | `POST .../docs/pages/{pageId}/attachments`, multipart `file` and `kind=IMAGE` | `add_doc_attachment` | `kanop doc-attachment add` |
| Replace the content | `PUT .../docs/attachments/{attachmentId}/content`, multipart `file` | `replace_doc_attachment` | `kanop doc-attachment replace` |
| Delete | `DELETE .../docs/attachments/{attachmentId}` | `delete_doc_attachment` | `kanop doc-attachment delete` |

Over MCP and the CLI the content travels in base64. See [REST API](/en/api/rest/), [MCP server](/en/api/mcp/) and
[CLI](/en/api/cli/).
