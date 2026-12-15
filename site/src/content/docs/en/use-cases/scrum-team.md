---
title: A Scrum team's sprint
description: Daily work of a team on the task board, and the burndown check before the stand-up.
---

Sofia and Daniel are team members of the Payments project, and Julien is its Scrum Master. Sprint 2, "SEPA
transfers and first refunds", is in progress: the Product Owner and Julien planned it and activated it on the
**Releases** tab, see [Planning](/en/user-guide/planning/). Team members, the Product Owner and the Scrum Master
change tasks; a stakeholder sees the board read-only.

![Task board of sprint 2 with a blocked task, tasks in progress and done tasks](../../../../assets/screenshots/en/light/board.png)

## Every day

1. Open the project, then **Task board**. The board opens on the sprint in progress, with its dates, the days
   left, the goal and the remaining time, for example "24.5 h remaining, initially 36 h".
2. Select **Take** on a task in **To do**, or drag it to **In progress**. A task nobody holds becomes yours, and
   your avatar shows on the card.
3. Update the remaining time of your tasks. A task in progress whose remaining time drops to 0 is done.
4. When you are stuck, choose **Block** in the task's menu. The card shows **Blocked** until someone unblocks it.

Work that belongs to no story, such as a production hotfix, goes in the **Urgent tasks** row. Work that comes back
every sprint goes in the **Recurrent tasks** row.

## Before the stand-up

Julien clicks **Charts** on the board. The **Remaining time** chart compares the hours left with the ideal line, which
goes from the remaining time at the start down to zero on the last day.

![Remaining time of sprint 2 against the ideal line](../../../../assets/screenshots/en/light/sprint-burndown.png)

A point above the ideal line means the team is behind, or that tasks were added after the start. The **Tasks**
and **Points** tabs show the same sprint as done tasks and done points. **Show data** gives the values as a table.

## End of the sprint

A story is done when its last task is done, or when someone marks it done from the board. On the last day, the
Scrum Master or the Product Owner opens the sprint on the **Releases** tab and selects **Close**. The confirmation
says where the unfinished work will go: unfinished stories, with their open tasks, move to the top of the next
sprint of the release, or back to the backlog when it was the last one. The sprint velocity is the sum of the
points of its done stories. A sprint closed too early can be reopened while the next sprint has not started.

Details: [Task board](/en/user-guide/board/), [Charts](/en/user-guide/charts/).
