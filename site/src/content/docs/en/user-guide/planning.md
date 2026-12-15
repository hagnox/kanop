---
title: Planning
description: Releases, sprints, generating sprints, planning stories, and activating, closing and reopening sprints.
---

A Scrum project plans its releases and sprints on the **Releases** tab (see [project
type](/en/user-guide/projects-and-roles/#project-type)). The Product Owner and the Scrum Master plan; the other
members follow. The tab shows one release at a time: the estimated stories of the backlog in a column on the left,
then one column per sprint of the release. The timeline at the bottom shows every release with its sprints and a
line for today; click a release there to open it. On a phone the page shows one column at a time: switch between
**Sprints** and **Backlog** in the bar.

![Planning page: release Checkout 1.0 with a done sprint, a sprint in progress and a waiting sprint](../../../../assets/screenshots/en/light/planning.png)

## Releases and sprints

A release has a name and a period, and is Waiting, In progress or Done. Only one release is in progress at a
time: you activate a release once the previous one is done, and close it once its sprints are done. The first
release of a project starts In progress, and activating a sprint of a waiting release activates the release
too. **New release** is in the "..." menu of the page header, or is its main button while the project has no
release.

A sprint belongs to a release and has a start and an end date. **New sprint** is the main button of the page
header. **Generate sprints**, in the "..." menu of the header, fills the rest of the release with consecutive
sprints of the length you choose, from 1 to 60 days. It proposes the project's
[sprint length](/en/user-guide/projects-and-roles/#preferences), 14 days by default.

Sprints are numbered across the project, whatever their release: Sprint 7, or S7 in the API and the command
line. The number of a deleted sprint is not used again.

Sprint charts cover the period between the start and end dates. Once the sprint starts, you can still
change the end date. The start date is fixed. Closing the sprint locks both dates.

## Plan stories

Drag an estimated story from the backlog column into a sprint. A planned or started story can also go from
one sprint to another, the sprint in progress included. It lands where you drop it and becomes In progress in
a sprint in progress, Planned in a waiting one. A done sprint takes no story.

To plan several stories at once, choose **Plan stories** in the sprint menu. The dialog lists the estimated
stories of the backlog with a total of the selected points; **Plan** puts the ticked ones in the sprint. It is
offered on every sprint that is not done.

Each sprint shows its planned points against its capacity. Unplanning a story sends it back to the backlog.
**Shift to next sprint**, in the story menu, moves a planned or started story to the top of the next sprint.

The sprint menu has two shortcuts:

- **Auto planning**, on a waiting sprint, asks for a planned velocity and takes the estimated stories of the
  backlog in rank order until the next one would go over it. A story whose dependency is not planned is
  skipped. The field starts with the velocity of the last closed sprint and names that sprint; once the stories
  are planned, the message says how many estimated stories are left in the backlog. When nothing is planned,
  it says why: the backlog has no estimated story, or the sprint is already full at that velocity.
- **Unplan all** sends every unfinished story of the sprint back to the top of the backlog. Done stories stay.

The release menu, and the "..." menu of the page header, have the same two entries for the whole release.
**Auto planning** fills the waiting sprints in order, each up to the planned velocity, and stops when no waiting
sprint is left; the sprint in progress does not change. **Unplan all** empties the waiting sprints from the last
one, so their stories come back to the top of the backlog in release order. On a phone the release menu opens
in a dialog.

## Sprint and release details

Click a sprint title, or the release name at the top of the page, to open it in the details panel. Its main
button is the next step: **Activate**, **Close** or **Reopen**. **Edit** opens the form, **Charts** opens the
[charts](/en/user-guide/charts/), and **Delete** removes it. **Previous** and **Next** walk through the sprints
of the release, or through the releases.

The **Details** tab shows the goal, dates, velocity and capacity of a sprint, or the dates, sprints and effort of
a release. Project members also see the Git tags linked to it, see
[release tags](/en/user-guide/repositories/#release-tags). The **Notes** tab holds the vision of a release, which
the Product Owner and the Scrum Master edit there, or the delivered version, definition of done and
retrospective of a sprint. **Attachments** holds the files of the sprint or release. When the
[retrospective app](/en/user-guide/apps/) is on, **Retrospective board** opens the board of the sprint.

## Activate, close, reopen

Each of these actions asks for confirmation and says where unfinished work will go. Only one sprint of the
project is in progress at a time.

- **Activate** needs the previous sprint of the release to be done. When the sprint has no definition of done,
  it takes the one of the previous sprint.
- **Reopen** needs the release to be in progress, no other sprint in progress, and the next sprint of the
  release, if there is one, still waiting. It is the way back from a sprint closed too early.

Create and estimate tasks on the [task board](/en/user-guide/board/) before activating the sprint.
If the estimates total zero at activation, Kanop uses the first positive total of remaining hours as
the burndown baseline. Adding tasks later changes the remaining work while the baseline stays fixed.

| Action | What happens |
| --- | --- |
| Activate | The sprint goes in progress and its planned stories become In progress. The sum of the task estimates at that moment is the baseline of the burndown chart. |
| Close | Unfinished stories move to the top of the next sprint of the release, or back to the backlog as Estimated when there is none; their unfinished tasks go with them, back to To do. Unfinished urgent tasks go back to To do in the next sprint, or are marked done when there is none. The velocity of the sprint is the sum of the points of its done stories. |
| Reopen | The sprint goes back in progress. Its velocity is computed again when it closes. |

Printing the cards of a sprint and generating its release notes have their own pages:
[Print cards](/en/user-guide/print-cards/) and [Release notes](/en/user-guide/release-notes/).
