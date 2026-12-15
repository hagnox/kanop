---
title: Writing pages
description: "Edit a page or one of its sections in Markdown with a live preview, cite stories, tasks and features, and save when someone else edited the page at the same time."
---

A page is written in Markdown and shown rendered. The Product Owner, the Scrum Master and the team members edit it;
stakeholders and readers of a public project read it. Creating, moving and deleting pages is described in
[Documentation pages](/en/user-guide/docs/).

## Read and write modes

A page opens in read mode, with nothing but the text. **Edit**, at the top right, switches to write mode: each section
gets an edit button by its heading, each diagram one on its top corner, and the section under the pointer is
outlined so you see what the button will edit. **Done** goes back to read mode.

![A page in write mode: an edit button by each heading and on the diagram's corner, the pointed section outlined](../../../../../assets/screenshots/en/light/docs-write-mode.png)

Write mode is in the address (`?mode=edit`), so a reload or a link sent to another member opens the page the same
way. A stakeholder or a public reader who opens such a link gets read mode.

## Edit the whole page

**Edit all (source)**, in write mode, opens the editor on the whole page: the title, a toolbar, the Markdown source and
a preview that follows what you type. When there is room, the source and the preview sit side by side and the
preview follows the section the cursor is in; otherwise the **Write** and **Preview** tabs switch between them. An empty
page shows **Write the page** instead.

![The page editor at 1440 px: title, toolbar, Write and Preview tabs over the Markdown source](../../../../../assets/screenshots/en/light/docs-editor.png)

**Save** writes a new version of the page. **Cancel** drops your edits, after asking if there are any. Both bring you back
to write mode. Ctrl+S saves (Cmd+S on macOS).

## Edit one section

On a long page, edit only the section you need: click the edit button by its heading. The section opens in an
editor at its place in the page, with its source, a preview, **Save** and **Cancel**. It runs from its heading to the next
heading of the same or a higher level, subsections included. The text before the first heading is a section too,
with its button at the start of its first line. Underlined headings, and headings inside a list or a quote, do not
start a section.

![A section open in its editor at its place, the rest of the page as it reads](../../../../../assets/screenshots/en/light/docs-section-edit.png)

You can open several sections at once. **Save** writes that section alone; the others stay open with what you typed.
**Cancel** or Escape asks before dropping changes. A section cannot be opened while a section that contains it, or that
it contains, is open: save or cancel that one first.

**Done**, **Edit all (source)** and leaving the page ask what to do with the sections you changed: **Save all**,
**Discard all** or **Keep editing**. **Save all** saves them in order and stops at the first one that fails: the sections saved before it
close, the rest stay open.

## Add a section

In write mode, **Add a section** appears under the section you point at or reach with the keyboard, and always at the
end of the page; on a touch screen these buttons stay visible. Give the heading and its level, then write the text
with the same toolbar and preview as a section editor. **Add the section** puts it after that section and its
subsections, and changes nothing else on the page.

![Adding a section at the end of the page: heading, level, text and a preview of the new section](../../../../../assets/screenshots/en/light/docs-section-add.png)

## The toolbar

The toolbar works on the selected text, or inserts a placeholder to type over. Ctrl+Z undoes its changes like
typing.

| Button | Writes | Shortcut |
| --- | --- | --- |
| **Heading** | `## `, then `### `, then no heading, on each click | |
| **Bold**, **Italic** | `**text**`, `_text_`; a second click removes them | Ctrl+B, Ctrl+I |
| **Bulleted list**, **Numbered list** | `- ` or `1. ` in front of each selected line | |
| **Link** | `[text](https://)` | Ctrl+K |
| **Code** | `` `code` ``, or a fenced block when the selection spans several lines | |
| **Table** | a two-column table | |
| **Mermaid diagram** | a diagram to start from, see [Mermaid diagrams](/en/user-guide/docs/diagrams/) | |
| **Reference** | a reference picked from a list, see below | |

## Markdown

Pages use CommonMark with tables. Addresses such as `https://example.com` become links, and links to other sites
open in a new tab. HTML typed in the source is shown as text, never run. A page shows only its own images, see
[Images and attachments](/en/user-guide/docs/attachments/). A body holds up to 512 KB of text; the editor warns
before you save more.

## References

`SHOP-12` (story), `SHOP-T12` (task), `SHOP-F3` (feature) and `SHOP-D4` (page) become links, `SHOP` being the project
key. Items of other projects work too. A reference to an item that does not exist, or that the reader cannot see,
stays plain text, so a page never reveals an item of a private project.

**Reference**, in the toolbar, lists the pages of the project. Type two characters or more to search the stories, tasks
and features of every project you can read as well. Picking one writes its reference at the cursor.

## Someone else edits the same page

The page you read shows the other members' saves without a reload. While you edit, your text is never replaced: a
notice says who saved, and **Reload** takes their version instead of yours.

If you save after someone else saved, Kanop asks what to keep:

| Choice | Result |
| --- | --- |
| **Copy my text and reload** | Your text goes to the clipboard and the editor shows the saved version, to merge by hand |
| **Reload** | The editor shows the saved version; your edits are dropped |
| **Overwrite** | Your text becomes the next version; the other one stays in the [page history](/en/user-guide/docs/history/) |

Two members editing two different sections both get their save. The question only comes when someone changed the
section you save, and **Overwrite** then replaces that section alone. If its heading was renamed or removed meanwhile,
a notice says the section is no longer on the page. A new section is still added when someone changed another part
of the page; if they changed the section it goes after, you choose between **Add anyway**, **Reload**, and **Copy my text
and reload**.

Leaving the page or closing the tab with unsaved edits asks first.

## Comments

The **Comments** section below the page works as on a story: every reader of the project reads the comments, and every
member, stakeholders included, can add one. See [Comments](/en/user-guide/comments/) for who edits and deletes
them. A comment you are typing counts as an unsaved change.

![Comments under a page: two comments and the input to add one](../../../../../assets/screenshots/en/light/docs-comments.png)

Comments are not versions of the page: they do not show in its history, and they are deleted with the page.

## API, MCP and CLI

| Action | REST | MCP tool | CLI |
| --- | --- | --- | --- |
| Read a page | `GET /api/v1/projects/{id}/docs/pages/{pageId}` | `get_doc_page` | `kanop doc-page get` |
| Save the title and body | `PUT .../docs/pages/{pageId}` with `{title, body, baseVersion}` | `update_doc_page` | `kanop doc-page update` |
| List the comments | `GET /api/v1/projects/{id}/doc-pages/{pageId}/comments` | `list_comments` with `targetType` `DOC_PAGE` | `kanop comment list --target-type DOC_PAGE --target <pageId>` |
| Add a comment | `POST .../doc-pages/{pageId}/comments` with `{body}` | `add_comment` with `targetType` `DOC_PAGE` | `kanop comment add --target-type DOC_PAGE --target <pageId> --body "..."` |

As in the editor, a save that started from an older version of the page is refused and changes nothing. See [REST
API](/en/api/rest/), [MCP server](/en/api/mcp/) and [CLI](/en/api/cli/).
