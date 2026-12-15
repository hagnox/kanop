---
title: Mermaid diagrams
description: "Draw flowcharts, sequence diagrams and other Mermaid diagrams inside a page."
---

A code block whose language is `mermaid` is drawn as a diagram, on the page and in the editor preview. The diagram
is text in the page, so it is edited like the rest of the body, its changes show in the page history, and a script
or an MCP client can write one. The **Mermaid diagram** button of the editor toolbar inserts a small flowchart to start
from.

![A page with a flowchart drawn from its Mermaid block](../../../../../assets/screenshots/en/light/docs-diagram.png)

````md
```mermaid
flowchart LR
  Idea[New idea] --> Story[Story in the sandbox]
  Story --> Sprint{Planned?}
  Sprint -- yes --> Done[Done]
  Sprint -- no --> Story
```
````

The syntax is Mermaid 11, see the [Mermaid syntax reference](https://mermaid.js.org/intro/syntax-reference.html).
Flowcharts, sequence diagrams and Gantt charts are the usual ones; class, state, entity relationship, pie, mind map,
timeline and the other Mermaid 11 types work too.

````md
```mermaid
sequenceDiagram
  Developer->>Kanop: Move the task to Done
  Kanop-->>Team: Live update
```
````

````md
```mermaid
gantt
  dateFormat YYYY-MM-DD
  section Sprint 4
  Pages tree   :a1, 2026-11-23, 4d
  Diagrams     :after a1, 3d
```
````

## Edit a diagram from the page

In [write mode](/en/user-guide/docs/writing/#read-and-write-modes), **Edit diagram** on the top corner of a diagram opens
its source with a preview, even when the diagram could not be drawn. While the source has a syntax error, the preview
keeps the last drawing it could make, under a notice. Saving replaces only that block and leaves the text around it
as it was. If someone changed the same diagram in the meantime, nothing is saved and the dialog says so.

## Describe it for screen readers

A screen reader announces a diagram by its kind, such as Flowchart. To say what it shows, add a title, and a
one-line description if needed, on lines of their own:

````md
```mermaid
flowchart LR
  accTitle: Release rollback steps
  accDescr: Alert, freeze deploys, roll back, check the metrics
  A[Alert] --> B[Freeze deploys] --> C[Roll back] --> D[Check metrics]
```
````

## What to expect

Diagrams follow the light or dark theme of Kanop; a diagram cannot set its own theme.

A diagram is shown as an image, so a page is safe to open whoever wrote it: links and `click` actions are not
followed, labels are plain text, and a diagram loads nothing from another site.

A block that does not parse shows "This diagram could not be drawn" with its source under it; the rest of the page
is shown normally. A diagram gets 10 seconds to draw; after that its source is shown under "This diagram took too
long to draw". A page draws at most 50 diagrams: the blocks after them stay as code.
