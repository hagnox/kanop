---
title: Charts
description: Sprint burndown and burnup, release burnup, velocity and parking lot, project velocity, Kanban throughput and cycle time.
---

To check progress on a Scrum release or sprint, open its details on the **Releases** tab. For the sprint
on the task board, use the chart button on the board. Open **Reports** for a project-wide view.
In Kanban projects, **Reports** shows how work flows across the board.

Every chart has a **Show data** button that lists its values in a table, except the parking lot, which prints
its figures next to each bar.

## Sprint charts

- **Remaining time**: the remaining hours each day against an ideal line that reaches zero on the
  last day. The line starts at the sum of task estimates when the sprint begins. If that sum is zero,
  Kanop uses the first positive total of remaining hours.
- **Tasks**: total tasks and done tasks, day by day.
- **Points**: total points and done points of the stories planned in the sprint.

The charts start with the sprint. Kanop records the day's values at every change in the sprint; a day without
activity repeats the day before.

![Sprint remaining time chart: ideal line from the 36 h baseline and the remaining time of the day](../../../../assets/screenshots/en/light/sprint-burndown.png)

## Release charts

- **Burnup**: the scope of the release in points against the done points, sprint after sprint.
- **Velocity / capacity**: for each sprint, its capacity (points planned when it started) against its velocity
  (points done when it closed).
- **Parking lot**: one bar per feature, in its colour, filled with the share of its stories that are done. Only
  stories planned in a sprint of the release count, and a feature with none is left out. The least advanced
  features come first.
- **Cumulative flow**: the number of stories in each state, stacked with done at the bottom. It has a point when
  the first sprint of the release starts, one at each sprint close, and one for the sprint in progress, which
  follows the board live.

The cumulative flow counts every story of the project, not only those of the release. Sprints closed before
Kanop recorded this chart have no point, so in an older release it starts with the first sprint started
since.

![Release burnup: release scope against done points per sprint](../../../../assets/screenshots/en/light/release-burnup.png)

![Velocity chart: capacity and velocity of sprint 1, capacity and current velocity of sprint 2](../../../../assets/screenshots/en/light/velocity.png)

![Release parking lot: one bar per feature, in its colour, with the share of its stories done](../../../../assets/screenshots/en/light/parking-lot.png)

![Cumulative flow: stories of the project in each state at the start, at the close of sprint 1 and for sprint 2 in progress](../../../../assets/screenshots/en/light/cumulative-flow.png)

## Project charts

The **Reports** tab of a Scrum project covers every release:

- **Velocity / capacity**: capacity against velocity of every closed sprint, release after release, each with its
  release name. A bar appears when a sprint closes.
- **Parking lot**: the bars of the release chart, counting every story of each feature whatever its state or
  release. A feature at 100 % has all its stories done.
- **Cumulative flow**: the release chart with the points of every release in a row.

![Project velocity: capacity and velocity of each closed sprint](../../../../assets/screenshots/en/light/project-velocity.png)

## Kanban metrics

The **Reports** tab of a [Kanban project](/en/user-guide/kanban/) measures the finished stories week by week,
Monday to Sunday:

- **Throughput**: the number of stories finished each week.
- **Cycle time**: for each story, the days from its first move to in progress to the time it was done. The chart
  shows the median and the 85th percentile of each week: half of the stories took the median or less, 85 %
  took the 85th percentile or less. Both are times that really happened, not averages.

Above the charts, the throughput, the median and the 85th percentile are given for the whole period. The table below lists the finished stories
with their dates; a key opens the story in the backlog.

![Kanban throughput: stories finished per week over the last 12 weeks](../../../../assets/screenshots/en/light/kanban-throughput.png)

![Kanban cycle time: median and 85th percentile per week](../../../../assets/screenshots/en/light/kanban-cycle-time.png)

The **Period** field sets the first and last day, up to one year, with shortcuts for the last 4, 12, 26 and 52
weeks. It shows the last 12 weeks by default. The period is in the page address, so a link or a reload shows
the same weeks.

The numbers come from the history of each story:

- A story counts when it is done now, in the week of its last move to done. A story reopened and finished again
  counts once, at the end.
- A story that went straight from To do to Done counts in the throughput but has no cycle time.
- Columns of the In progress category, such as a Test column, are part of the cycle.
- Days follow the **Time zone** of the project [preferences](/en/user-guide/projects-and-roles/#preferences);
  without one, the server's reports time zone (`KANOP_REPORTS_TIME_ZONE`).

The same data is available as JSON from the REST API and the MCP server, see
[Integration recipes](/en/integrations/rest-recipes/).
