---
title: draw.io diagrams
description: "Draw and edit draw.io diagrams in a page, once the project enabled the app and the administrator turned draw.io on."
---

A page can show diagrams drawn in draw.io (diagrams.net). The editor opens full screen inside Kanop, and each
save stores the diagram as an attachment of the page. For diagrams written as text, which need nothing, see
[Mermaid diagrams](/en/user-guide/docs/diagrams/).

The editor is the [draw.io diagrams app](/en/user-guide/apps/#drawio-diagrams). It needs the app enabled in the
project by its Product Owner or Scrum Master, and draw.io turned on by the administrator, see
[draw.io editor](/en/administration/drawio/). Without both, the editor has no draw.io
button; diagrams drawn earlier are still shown and kept.

## Draw a new diagram

The Product Owner, the Scrum Master and the team members draw diagrams while editing a page:

1. Put the cursor where the diagram goes in the source.
2. Click **draw.io diagram** in the editor toolbar. When the page already has diagrams, it opens a menu: choose
   **New diagram**.
3. Draw. The editor uses the language and the light or dark theme of Kanop.
4. Click **Save** to store the diagram and go on drawing, or **Save & Exit** to store it and close the editor.

The first save adds a file such as `diagram-1.drawio.svg` to the attachments of the page. When the editor closes,
`![diagram-1.drawio.svg](attachment:12)` is written at the cursor. Replace the text between the brackets with what
the diagram shows, since screen readers read it, then save the page to keep it.

## Edit a diagram

You can open a diagram again from three places: in the editor, the **draw.io diagram** menu under **Edit a
diagram**; in write mode, the edit button next to the diagram; in either mode, **Edit** on its row of the
**Attachments** section. Each save
replaces the file, and every place that shows the diagram shows the new drawing. The page source does not change.

The page history does not record drawing changes: only the last saved drawing is kept.

**Exit** in draw.io, or **Close** above it, closes the editor. If the drawing changed since the last save, Kanop asks first.
If draw.io does not answer within 30 seconds, a message says so: the address the administrator set cannot be reached
from your browser. Close the editor; the page is not affected.

## Where a diagram is kept

A diagram is one image file that also carries the drawing, so the same file is shown in the page and opened in
the editor. It shows on a white background in both themes, and its text can look simpler in the page than in
the editor. The diagram is listed in the **Attachments** section and counts toward the same limits as images, see
[Images and attachments](/en/user-guide/docs/attachments/). The drawing passes between Kanop and draw.io inside
your browser. The draw.io editor itself is loaded from the address the administrator chose: the public diagrams.net
service or a server of your organisation.

## API, MCP and CLI

A `.drawio.svg` file made elsewhere is added with `kind=DRAWIO`: `POST
/api/v1/projects/{id}/docs/pages/{pageId}/attachments`, the MCP tool `add_doc_attachment` or
`kanop doc-attachment add`, and replaced with `replace_doc_attachment`. The file must carry its drawing, in the
`content` attribute of the SVG root. While draw.io is off or the app is not active in the project, the server
refuses diagrams. A [space](/en/user-guide/docs/spaces/) has no apps and its pages do not offer the editor, but
a diagram sent there this way is accepted while draw.io is on.
