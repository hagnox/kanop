---
title: Pages linked to code
description: "Link a page to paths of a repository, see when merged changes make it out of date, and mark it reviewed."
---

A page that documents code can be linked to a repository of the project and to the paths it describes. When a pull
or merge request that changes one of these paths is merged into the repository's default branch, the page is
flagged to review, with a link to the request, until someone marks it reviewed.

This is the [Pages linked to code app](/en/user-guide/apps/#pages-linked-to-code). The Product Owner or the Scrum
Master enables it in the project. It works with the GitHub,
GitLab, Gitea and Forgejo repositories [linked to the project](/en/user-guide/repositories/#link-repositories), once
their webhook is set up: the merged requests come from it. Bitbucket does not report the files a request changes,
so its repositories cannot be linked.

## Link a page

The Product Owner, the Scrum Master and the team members link a page while
[editing it](/en/user-guide/docs/writing/):

1. Open the page and click **Edit**.
2. Under the page title, click **Link to code**.
3. Choose the **Repository**.
4. Type each path in **Paths** and press Enter after each one.
5. Click **Save**.

A path starts at the repository root. It can be a file (`docs/setup.md`), a folder, where `src/auth` covers
everything under it, or a pattern: `*` matches one folder level, `**` any depth, `?` one character. A page takes up
to 20 paths.

Under the page title, the **Documents** line then shows the repository, with a link to it on the forge, and the paths.
While editing, **Edit link** on that line changes the repository or the paths. Changing the repository drops the
pending reviews. **Remove link**, in the same dialog, removes the link after a confirmation: the page is no longer
flagged and its pending reviews are dropped.

## A page to review

When a merged request changes a linked path, the page shows **To review** next to its reference, and a notice above
the text lists the merged requests with their number, title and merge date. Each one opens the request on the
forge. A request flags the page once, however many of its paths it changed.

![A page to review, with the merged requests and the paths it documents](../../../../../assets/screenshots/en/light/docs-code-review.png)

Read the changes, update the page if it needs it, then click **Mark reviewed** in the notice: the badge and the notice
go away until the next merged change. Stakeholders and readers of a public project see the notice without the
button.

## Pages to review

**To review**, at the top of the project's **Docs** tab, lists every page to review with its repository and the merged
requests, and shows how many there are. Each page name opens the page, and **Mark reviewed** takes it out of the list.
The button is there only while the app is enabled in the project.

![The list of pages to review](../../../../../assets/screenshots/en/light/docs-reviews.png)

While the app is off, a page shows no **Edit link** button. Its link can still be removed and the page marked
reviewed through the API.

## API and MCP

| Action | REST | MCP |
| --- | --- | --- |
| Read the link of a page | `GET /api/v1/projects/{id}/docs/pages/{pageId}/code-link` | `get_doc_page_code_link` |
| Link a page | `PUT /api/v1/projects/{id}/docs/pages/{pageId}/code-link` | `set_doc_page_code_link` |
| Remove the link | `DELETE /api/v1/projects/{id}/docs/pages/{pageId}/code-link` | `delete_doc_page_code_link` |
| Mark a page reviewed | `POST /api/v1/projects/{id}/docs/pages/{pageId}/reviewed` | `mark_doc_page_reviewed` |
| List the pages to review | `GET /api/v1/projects/{id}/docs/reviews` | `list_doc_page_reviews` |

Linking a page needs the app, and a Bitbucket Cloud repository cannot be linked. The details are in the
[REST API](/en/api/rest/) and [MCP server](/en/api/mcp/) pages.
