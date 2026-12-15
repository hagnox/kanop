---
title: Details panel, tags and history
description: The details panel of stories, tasks, features, sprints and releases, the search of the top bar, tags and the history of an item.
---

Click a story, a task or a feature to open it in the details panel, on the right of the page. **Previous** and
**Next** walk through the items of the page, **Focus mode** gives the panel the full width, and the menu holds the
actions on the item. Escape or the close button closes the panel, after asking if you have unsaved edits.

While a story or a task is open, its card is outlined on every page that shows it and the other cards turn
grey, so you can find it on the board.

| Item | Tabs |
| --- | --- |
| Story | Details, Comments, Attachments, Tests, Tasks, History, Development, Documentation, and Planning poker when its app is on |
| Task | Details, Comments, Attachments, History, Development, Documentation |
| Feature | Details, Comments, Attachments, Stories, History, Documentation |
| Release, sprint | Details, Notes, Attachments |

When the panel is too narrow for every tab, the last ones move to More. The arrow keys go through its list
and Enter opens the tab.

The **Tasks** tab of a story can [generate tasks from a template](/en/user-guide/story-templates/). The
**Development** tab lists the commits, branches and reviews of the [linked repositories](/en/user-guide/repositories/).
The **Documentation** tab lists the pages that cite the item, see [Documentation](#documentation) below. Sprints
and releases open in the same panel from **Releases**, see [Planning](/en/user-guide/planning/).

The panel shows the changes other people make to its item as they happen, see
[Live updates](/en/user-guide/live-updates/).

## Links to an item

The open item and its tab are in the page address, so a copied link opens the same view for someone else:

```text
https://kanop.example.org/projects/SHOP/backlog?story=42&tab=comments
https://kanop.example.org/projects/SHOP/features?feature=7
https://kanop.example.org/projects/SHOP/planning?sprint=12
https://kanop.example.org/projects/SHOP/kanban?task=88
```

Each page keeps its open item this way: `?story=` on the backlog, `?feature=` on Features, `?story=`,
`?release=` or `?sprint=` on Releases, `?story=` or `?task=` on the [task board](/en/user-guide/board/) and
on the Kanban board, where `?task=` opens the story of that task. A story opened from a link lands in the view
that holds it: Sandbox, Backlog or Done.

A story also has a short address built from its number: `/projects/SHOP/stories/12` opens SHOP-12.
**Copy permalink**, in the story menu, copies it.

The browser's Back button closes the panel or returns to the previous item, and Forward opens it again. A link
to an item that does not exist, or that you cannot read, says that the item cannot be found.

## Search

The search field of the top bar finds stories, tasks, features and documentation pages in every project you
can read: yours and the public ones, or all of them for an administrator. Press `/` outside a text field to go
to it.

- A reference finds one item: `SHOP-12` is story 12 of project SHOP, `SHOP-T12` its task 12, `SHOP-F3` its
  feature 3 and `SHOP-D4` its page 4.
- A number, `12` or `#12`, finds the items with that number in all your projects.
- Other text finds the items that hold every word, in any order, ignoring case and accents, in the name or the
  description (the title or the text of a page). `page login` finds "Login page".

Results appear from the second character, grouped by type: the exact reference first, then the names that start
with the text, then the other matches, newest first. A result found in a description shows the words around
the match. Above the results you can keep one type, or **Only SHOP** to stay in the current project. Each group
shows five items, and **More stories** (or tasks, features, pages) shows five more. A search that runs longer than
five seconds is stopped: add words, or keep **Only SHOP**.

Use the arrow keys to move into the results and Enter to open one. Escape closes the list, and a second
Escape clears the field. A story opens in the backlog, a feature in Features, a page in the project's
[documentation](/en/user-guide/docs/). A task opens on the task board or the Kanban board, or in the Tasks tab
of its story when that story is in no sprint.

## Documentation

The **Documentation** tab of a story, a task or a feature lists the [documentation pages](/en/user-guide/docs/)
that cite it. A page cites an item when its text holds the item's reference, such as `SHOP-12`, `SHOP-T7` or
`SHOP-F3`. A reference inside a code block or inline code does not count.

Each entry gives the page title, its reference, and who changed it last and when. Pages of other projects you
can read are listed too, marked with their project, for example "In project OPS". With no citing page, the
tab gives the reference to write and a link to the project's documentation.

## Tags

Stories, tasks and features carry up to 20 tags, edited in the **Details** tab. The **Tags** field opens the tag
catalogue: tick the tags to add and untick the ones to remove. You can also type to filter the list and press
Enter to add the tag that matches; when several still match, Enter adds none. Changing the tags of an item
needs the right to edit it.

![Tags field of a story open on the catalogue, with two tags ticked](../../../../assets/screenshots/en/light/tag-picker.png)

Tags come from a closed catalogue: the global tags, managed by the administrators, and the project's tags,
managed by the Product Owner and the Scrum Master (see [Tags](/en/user-guide/tags/)). A name outside the
catalogue cannot be added. When nothing matches, the list says so and links the Product Owner and the Scrum
Master to the project's tags.

A tag keeps its catalogue colour everywhere: in the field, on the cards of every board and in the search
results. On a card, the tags that fit are shown in a row under the feature, and "+n" stands for the others;
point at it, or move the keyboard focus to the card, to read them.

![Story card with its feature on one row and its tags on the row below, "+1" for the tag that does not fit](../../../../assets/screenshots/en/light/note-tags.png)

Renaming or recolouring a tag changes it on every item that carries it. An archived tag stays on its items,
crossed out in the field, but can no longer be added. Deleting a tag removes it from every item.

In the backlog, with several stories selected, **Add the tag** adds one tag to each of them.

## History

The **History** tab lists what happened to the item, newest first: its creation, each changed field with the old
and the new value, state changes and comments, each with who did it and when. A state change caused by a
sprint, a release or a forge event names that cause, for example "Sprint 3 started" or "Automatic: review
merged, acme/payments #12" (see [automatic transitions](/en/user-guide/repositories/#automatic-transitions)).
