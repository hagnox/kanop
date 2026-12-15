---
title: Page history
description: "List the versions of a page, read an old one, compare two of them and restore an older one."
---

Open **History** at the top right of a page to see earlier versions. Anyone who can read the page can
view its history. Kanop creates version 1 with the page and adds a version whenever you save a change
to the title or body. By default, Kanop keeps the latest 100 versions. Once the limit is reached, each
new version replaces the oldest. An administrator can change the limit.

![The history of a page: versions on the left, the changes between two versions on the right](../../../../../assets/screenshots/en/light/docs-history.png)

## Read an old version

The list on the left shows the versions newest first, with their title, author and date; the newest is marked
**Current**. Click a version and choose **Read** to see its title and body as they were. The address keeps the version and
the view, so you can send a link to it.

## Compare two versions

**Changes** compares the chosen version with the one before it, and **Compared with** picks another one. The older version
is always the starting point. Removed and added lines are marked, and a title change shows the old and new
title above the text. Two versions that differ only in their line endings show **No visible change**. A comparison
stops after 5,000 lines and says how many more lines are not shown.

## Restore a version

The Product Owner, the Scrum Master and the team members can bring an old version back: choose it, click **Restore
this version** and confirm. Its title and body are saved as a new version, so nothing is lost: restoring version 2 of
a page at version 5 creates version 6, and versions 3 to 5 stay. Restoring a version that matches the current one
changes nothing.

If someone saves the page while you restore, the restore is refused and the list shows their version: choose again.
Stakeholders and readers of a public project see no **Restore** button, and an archived project is read only.

## API, MCP and CLI

| Action | REST | MCP tool | CLI |
| --- | --- | --- | --- |
| List the versions | `GET /api/v1/projects/{id}/docs/pages/{pageId}/versions` | `list_doc_page_versions` | `kanop doc-page-version list` |
| Read a version | `GET .../docs/pages/{pageId}/versions/{n}` | `get_doc_page_version` | `kanop doc-page-version get` |
| Compare two versions | `GET .../docs/pages/{pageId}/diff?from=1&to=3` | `compare_doc_page_versions` | `kanop doc-page-version compare` |
| Restore a version | `POST .../docs/pages/{pageId}/versions/{n}/restore` with `{"baseVersion": 5}` | `restore_doc_page_version` | `kanop doc-page-version restore` |

`baseVersion` is the current version of the page: if the page was saved since, the server answers 409 and writes
nothing. See [REST API](/en/api/rest/), [MCP server](/en/api/mcp/) and [CLI](/en/api/cli/).
