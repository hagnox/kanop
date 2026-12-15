---
title: My tasks
description: The tasks you hold in every project, and your sprint tasks sorted for the daily meeting.
---

**My tasks**, the first entry of the menu under your avatar, lists the tasks you are responsible for across all your
projects. Use it to see what is on your plate before the daily meeting or when you come back to work. It has
two tabs.

## Open tasks

This tab lists your tasks to do or in progress, grouped by project. In a Scrum project these are the tasks of the
sprints not yet done, the sprint in progress and the planned ones. In a Kanban project they are all your tasks
that are not done. Tasks in progress come first.

Each row shows the task number, its name, its state, a lock when it is blocked, and its remaining time. The name
opens the task on its board, the project name opens the project. An archived project is marked **Archived**.

![My tasks listing four tasks of the Webshop project and one of the Mobile app project](../../../../assets/screenshots/en/light/my-tasks.png)

## Daily meeting

Pick a Scrum project: the tab lists your tasks of its sprint in progress in the order you talk about them in a
daily meeting: in progress, blocked, done, then to do. **Done in the last** sets how far back the done tasks go:
1, 2, 3 or 7 days.

The tab opens on the project you last worked in, or else on the first one where you hold tasks. Kanban and archived
projects are not offered, and a project without a sprint in progress says so.

![Daily meeting tab of the Webshop project, with one task in each section](../../../../assets/screenshots/en/light/my-tasks-daily.png)

The same lists are in the REST API, `GET /api/v1/me/tasks` and `GET /api/v1/projects/{id}/daily-tasks?days=1`
(`days` from 1 to 30), in the MCP tools `list_my_tasks` and `get_my_daily_tasks`, and in the CLI with
`kanop my-task list` and `kanop my-daily-task get`.
