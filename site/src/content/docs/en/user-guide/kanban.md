---
title: Kanban board and columns
description: Move stories outside sprints through Kanban columns, set WIP limits and customize the columns of both boards.
---

A [Kanban project](/en/user-guide/projects-and-roles/#project-type) has no sprints: its stories move across
the columns of the **Kanban** tab, from Accepted to Done. A card shows the same items as in the backlog, with its
feature as a coloured chip and on its left edge. Click a story to open it in the details panel.

![Kanban tab of the Support desk project: two stories to do, two in progress and one done](../../../../assets/screenshots/en/light/kanban.png)

**New story**, in the page header, adds a suggested story to the sandbox, like the **Create** menu. It reaches the
board once accepted. Team members, the Product Owner and the Scrum Master move stories by drag and drop, or
from the keyboard with the **...** menu of a card.

Click avatars under the title to keep the stories created by those people; people who have left the project
are in the `+N` menu, under **Former members**. While a filter is on, the column counts and WIP limits still count
every story, and stories move with their **...** menu only, because a drop among the visible cards would not
give their place in the column.

## What a move does

The category of the target column decides the new state of the story:

| Category | Story state after the move |
| --- | --- |
| To do | Estimated if it has an effort, Accepted otherwise |
| In progress | In progress, without a sprint |
| Done | Done; its acceptance tests become Success |

A column can have a WIP limit. Its header shows the number of stories against the limit, and warns when the
limit is reached. A move into a full column is refused; moving a story within its column always works.

The **Reports** tab measures the flow of the board: weekly throughput and cycle time of the finished stories, see
[Kanban metrics](/en/user-guide/charts/#kanban-metrics).

## Board columns

Each project has its own columns for the task board and for the Kanban board. **Project settings** shows those of
the project type: **Board columns** in a Scrum project, **Kanban columns** in a Kanban project. A new project starts
with To do, In progress and Done on both boards. The Scrum Master edits them; the owner of the project's team
can too.

A column has a name, a category (To do, In progress or Done) and an optional **WIP limit**. The category sets the
state of the items in the column. For example, a Test column in the In progress category, placed between In progress
and Done, holds work that is built but not yet checked: its tasks count as in progress in the charts.

- Columns are ordered by category: all To do columns, then In progress, then Done. Within a category, move them
  left or right.
- Each category keeps at least one column, and names are unique on a board.
- Deleting a column moves its items to the first column of the same category.

On the [task board](/en/user-guide/board/), a task moved between two columns of the same category keeps its
state.
