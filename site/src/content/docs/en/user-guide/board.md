---
title: Task board
description: Follow the tasks of a sprint, their states, owners and remaining time.
---

Open **Task board** in a Scrum project to follow the team's work on a sprint. Click the sprint name at
the top to switch sprints. The list groups them by release. Below the name, check the release, sprint
status, dates, remaining work and sprint goal. During the sprint, you also see how many days are left.

Each story of the sprint has its own lane, after two lanes of tasks that belong to no story:

- **Urgent tasks** belong to the sprint only, for work that cannot wait for a story.
- **Recurrent tasks** come back every sprint. **Copy from previous sprint**, in that lane, adds the recurrent
  tasks of the project's previous sprint as new To do tasks, with their description, notes, colour, tags,
  initial estimate and responsible. It is refused on the first sprint, or when the previous sprint has no
  recurrent task.

The columns are To do, In progress and Done unless the project has
[its own columns](/en/user-guide/kanban/#board-columns). The project's
[preferences](/en/user-guide/projects-and-roles/#preferences) can hide the urgent or the recurrent lane, limit
how many urgent tasks are in progress at once, and decide whether a new task goes to the member who creates it
and a started task to the member who starts it.

Team members, the Product Owner and the Scrum Master change tasks; stakeholders see the board read-only. You
can add tasks before the sprint starts, but they move between columns only once it is in progress. When the
sprint is done, the board is read-only.

![Task board of sprint 2: one row per story, a blocked task in To do, tasks in progress and done](../../../../assets/screenshots/en/light/board.png)

## Find a task

The search keeps the tasks whose name contains the text, or the task with that number (`12` or `#12`). Click
avatars to keep the tasks of those people; people who have left the project but still hold tasks are in the
`+N` menu, under **Former members**. The filter menu offers **All tasks**, **My tasks**, **Free tasks** and
**Blocked tasks**, each with its count. The filters add up. The chart button at the end of the bar opens the
[charts](/en/user-guide/charts/) of the sprint.

A card shows the task's number and name, the feature of its story (as a coloured chip and on the card's left
edge), its tags, its remaining time until it is done, and its responsible. Urgent and recurrent tasks have no
story, so no feature. A task can also have a colour of its own, set in its **Color** field like a
[story's](/en/user-guide/backlog/): its card is then filled with it, and the chip still shows the feature.

![Task cards filled with their own pink colour, the feature shown by its chip](../../../../assets/screenshots/en/light/board-task-colour.png)

## Work on a task

- Add a task with the **+** card at the end of the To do cell of a lane. In an empty urgent or recurrent lane,
  use **Add an urgent task** or **Add a recurrent task** next to the lane title.
- Click **Take** on a free task to become its responsible, and **Stop working on it** to release it. A task
  held by someone else cannot be taken: its responsible releases it first, or the Product Owner or the
  Scrum Master does when it is abandoned. Each change of responsible is kept in the task's history.
- Drag a task to another column, or use **Move to...** from the keyboard.
- Update the remaining time in hours. Setting the remaining time of a task in progress to 0 marks it done.
- When a task is stuck, choose **Block** in the **...** menu of its card or of the details panel. A red badge
  marks its card until someone unblocks it. Urgent tasks carry an orange badge.

In the Peetic sample project, for example, a developer takes "Write the search page" in the lane of
"Search profiles by breed", drags it to In progress, and lowers its remaining time each day.

The **...** menu of a card, and of the details panel, lists what you may do with the task:

- **Copy** adds a copy of the task to To do in the same lane, with its description, notes, colour, tags and
  responsible. Comments and files are not copied.
- **Turn into story** makes the task a sandbox story, with its description, notes, tags, comments and files,
  then deletes the task. The confirmation links to the new story.
- **Move to any story...** moves the task under another open story, see below.
- **Delete** removes the task.

**Turn into story** and **Delete** are for the Product Owner, the Scrum Master, and the responsible or creator
of a task that is not done. A done task cannot be turned into a story, whatever your role. **Move to any
story...** follows the rule of a state change: the Product Owner, the Scrum Master, the responsible or creator,
or anyone when nobody holds the task.

### Move a task to another story

**Move to any story...** accepts any open story of this sprint, of a later one, or not planned yet. Type part
of a key or name to find it: the list puts this sprint first, then each other sprint by name, then the stories
not planned yet. The task keeps its notes, remaining time, tags, comments and history. If the new story is not
in the running sprint, the task leaves the board and goes back to To do. A done task, or a task of a done
story, cannot move.

In a Kanban project the list puts the stories of the Kanban board first, then the sandbox stories. The task
keeps its state under a story of the board, and goes back to To do under a sandbox story.

![Story picker of "Move to any story", the open stories grouped by sprint](../../../../assets/screenshots/en/light/board-move-to-story.png)

### Open a task or share it

Click a task to open it in the details panel, with its **Details**, **Comments**, **History** and
**Development** tabs. Click the story at the start of a lane to open the story. Messages name a task by its
key, such as `SHOP-T88`, the same key the panel shows and commit messages use.

The page address names the sprint and the open task or story with its tab, so you can paste it in a chat: the
link opens the sprint that holds the item, for example `.../projects/SHOP/board?task=88`.

## The story at the head of its lane

The start of a lane sums up its story: key, name and tags, effort (or "?" when it is not estimated), state and
remaining time. Once the story is in progress it also shows the state of its acceptance tests and a bar of its
done tasks. Counters give the number of documentation pages that cite the story, then of comments, acceptance
tests and tasks; each one opens the story on that tab.

The menu beside it holds the story actions that make sense in a sprint: **Details**, **Mark as Done** or
**Mark as In progress**, **Shift to next sprint**, **Copy**, **Copy permalink** and **Unplan**. You see only
those your role allows: moving the story between sprints is for the Product Owner and the Scrum Master,
**Copy** for the team and the Product Owner. Unplanning a story in progress asks for confirmation, and so does
**Mark as Done** while tasks are open or acceptance tests have not all passed.

## Done tasks and done stories

While the sprint is in progress, the Done cell of a lane folds when it holds 5 done tasks or more, or when its
story is done. **Show N done tasks** unfolds it.

A story is done when its last task is done, unless the project has turned off the **Story done with its last
task** [preference](/en/user-guide/projects-and-roles/#preferences). You can also mark it done from the board:
its open tasks become done and its acceptance tests Success. A done story can be reopened while the sprint is in
progress.

![The same task board on a 768 px wide screen](../../../../assets/screenshots/en/light/board-768.png)
