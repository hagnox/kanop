---
title: Attachments
description: Attach mockups, screenshots and documents to stories, tasks, features, releases and sprints.
---

Attach the mockup, the screenshot of a bug or the specification where the team needs it. Stories, tasks,
features, releases and sprints have an **Attachments** tab in their
[details panel](/en/user-guide/details/); releases and sprints open it from the [**Releases**](/en/user-guide/planning/)
tab. The tab shows how many files are attached, and story and task cards show a paperclip with the same number.

![Attachments tab of a story with three files and the field to add one](../../../../assets/screenshots/en/light/story-attachments.png)

## Add and download a file

Drop a file on the field at the top of the tab, or click the field and choose it. Any type of file is accepted.

| Limit | Value |
| --- | --- |
| Size of a file | 4 MB |
| Files per item | 200 |
| Per project | 500 MB, shared with the [attachments of documentation pages](/en/user-guide/docs/attachments/) |
| Per user | 1 GB for the files you added, in every project and space together |

Click a file's name or **Download** to save it. Files are always downloaded, never opened in the browser, so a document
cannot run anything in Kanop. **Delete** asks for a confirmation: a deleted file cannot be restored. Deleting an item
deletes its attachments.

![Attachments tab of a sprint in the planning details panel](../../../../assets/screenshots/en/light/sprint-attachments.png)

## Who can do what

| Action | Who |
| --- | --- |
| See and download attachments | everyone who can read the project |
| Attach and delete files | the Product Owner, the Scrum Master and the team members |

In an archived project, attachments are read only. Files that someone else adds or deletes show up in the open tab
and on the cards without a reload.

The [MCP server](/en/api/mcp/) and the [CLI](/en/api/cli/) list, read, add and delete attachments too
(`kanop attachment list|get|add|delete`).
