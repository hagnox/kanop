---
title: Release planning
description: A Product Owner turns suggestions into a ranked, estimated backlog and plans a release.
---

Claire is the Product Owner of Payments and owns the backlog. Julien, the Scrum Master, and the team estimate
the stories. Claire and Julien plan the release together.

## Triage the sandbox

Anyone in the project can suggest a story, and it lands in the **Sandbox** view of the **Backlog** tab. Claire
opens each suggestion and chooses **Accept** in its menu to move it into the backlog, or leaves it in the sandbox. Hannah, a stakeholder, has suggested "Apple Pay
and Google Pay" and "Export refunds to accounting".

## Rank and estimate

In the **Backlog** view, Claire drags the stories into priority order; **Move up** and **Move down** do the same
from the keyboard. Features group stories under a larger goal and give them their colour in every list.

![Backlog of Payments, ranked, with feature colours](../../../../assets/screenshots/en/light/backlog.png)

The team estimates the accepted stories in points, on the project's planning poker scale (Fibonacci or
integers): open a story and pick a value in its **Effort** field, or run a round with the
[planning poker app](/en/user-guide/apps/#planning-poker). The story becomes Estimated. Only estimated stories
can be planned.

## Plan the release

1. On the **Releases** tab, create the release with **New release** and give it its dates, here "Checkout 1.0".
2. Create the first sprint with **New sprint**, or click **Generate sprints** to fill the release with consecutive
   sprints of the project's sprint length, 14 days unless changed (1 to 60 days).
3. Drag estimated stories from the backlog into each sprint. Each sprint shows its planned points against its
   capacity.
4. When the team starts, click the title of the first sprint and select **Activate**. Its planned stories become
   In progress, and the team takes over on the [task board](/en/user-guide/board/).

![Planning of Checkout 1.0 with a done sprint, a sprint in progress and a waiting sprint](../../../../assets/screenshots/en/light/planning.png)

## Check the release after each sprint

**Charts** on the release opens four tabs: **Burnup**, **Velocity / capacity**, **Cumulative flow** and
**Parking lot**. Burnup compares the scope of the release with the done points, sprint by sprint. When the scope
line rises, stories were added to the release.

![Release burnup of Checkout 1.0](../../../../assets/screenshots/en/light/release-burnup.png)

Velocity / capacity compares, for each sprint, the points planned when it started with the points done when
it closed. The sprint in progress shows what it has done so far.

![Velocity of the sprints of Checkout 1.0](../../../../assets/screenshots/en/light/velocity.png)

Sprint 1 closed at 16 points and sprint 2 holds 18. Claire keeps the last stories of sprint 2 ready to move
back to the backlog if the team falls behind.

Cumulative flow shows how many stories of the project are in each state as the sprints go, and Parking lot
how far each feature is. See [Charts](/en/user-guide/charts/#release-charts).

A script or an assistant reads the same numbers from `GET /api/v1/projects/{id}/releases/{releaseId}/report`
or from the MCP tool `get_release_report`.
