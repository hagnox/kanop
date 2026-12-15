---
title: Backlog
description: Suggest, accept, rank and split stories, and track their acceptance tests.
---

The **Backlog** tab holds the project's stories. Pick a view in the toolbar: **Sandbox** for the suggested
stories, **Backlog** for the accepted and estimated ones, **Done**, or **All**. A new project starts empty: add
its first stories with **New story**, see [Stories](#stories).

You can filter by key or name, by feature, by type, by tag or by [actor](/en/user-guide/actors/). To keep
only the stories some people created, click their avatars; click again to drop the filter. People who have
left the project are under **Former members**. Clicking a tag on a card filters on that tag too.

The view and the filters are in the page address: a reload keeps them, and the copied address opens the same
filtered backlog for someone else. The display, as a list or as notes, is remembered for each view.

To keep a set of filters, choose **Saved filters**, then **Save current filters**, and give it a name. A saved
filter is yours alone. A Product Owner or Scrum Master can tick **Share with the project**: every member then
finds it under **Shared with the project** and gets the same stories. Choosing a saved filter sets the filters
again and shows its name on the button; beside it you rename or delete your own filter, and a Product Owner or
Scrum Master can also rename or delete a shared one. Deleting a filter changes no story. Two filters you can
see cannot have the same name.

![Saved filters menu of the backlog: a filter shared with the project and two private ones](../../../../assets/screenshots/en/light/saved-filters.png)

![Backlog tab of the Payments project: ranked stories with their feature colour](../../../../assets/screenshots/en/light/backlog.png)

The colour on the left edge of a card is the colour of its feature. Features have their own tab, see
[Features](/en/user-guide/features/). How to move between tabs is described in
[Navigation](/en/user-guide/projects-and-roles/#navigation).

A story can also have a colour of its own, set in its **Color** field and removed with **None**. Teams use it by
convention, for example pink for technical stories. The card is then filled with that colour, like a feature
card, with its text in black or white so it stays readable. Its feature is still shown by its chip.

![Story cards filled with their own pink colour, the feature shown by its chip](../../../../assets/screenshots/en/light/backlog-story-colour.png)

The **Color** field works the same for features, stories, tasks and story templates: pick one of the palette
swatches, **None** where the colour is optional, or **Other color** to choose any colour or type its code, such
as `#0a7d4f`. Tags keep to their own palette.

![Color field of a story: the palette swatches, None, and the Other color panel with its colour area, hue slider and code field](../../../../assets/screenshots/en/light/color-picker.png)

## Stories

A story is a user story, a defect or a technical item. It has a name, a description, notes and up to 20 tags,
and can belong to a feature and depend on another story.

Any project member can suggest a story with **New story**; it lands in the sandbox. Its creator can still edit it
while it is suggested, and delete it until it is planned, without being Product Owner. The Product Owner and the
Scrum Master can also [import issues](/en/user-guide/repositories/#import-issues) from a linked GitHub,
GitLab, Gitea or Forgejo repository.

| State | Reached when |
| --- | --- |
| Suggested | the story is created |
| Accepted | the Product Owner accepts it into the backlog |
| Estimated | the team gives it an effort in points |
| Planned | it is put in a sprint |
| In progress | its sprint starts, or it enters an in-progress column of the [Kanban board](/en/user-guide/kanban/) |
| Done | it is marked done |

In the Peetic sample project, the **Sandbox** view holds four suggestions, such as "Detect the location
automatically". The **Backlog** view holds three estimated stories, among them the defect "Resizing the pet
profile breaks its layout", and three accepted stories that still wait for an effort, such as "Geographical
search".

Click a story to open it in the details panel, see [Details panel, tags and history](/en/user-guide/details/).

In the details panel the effort is saved as soon as you pick it, and an accepted story becomes Estimated; a
typed effort is saved on Enter or when you leave the field. The eraser beside it clears the estimate. Picking
an effort does not touch the other fields: save them with **Save** as usual.

## Ranking the backlog

The Product Owner ranks the sandbox and the backlog by drag and drop, or from the keyboard with **Move up** and
**Move down**. Clear the filters first: ranking is off while a filter is active.

A story you accept goes to the bottom of the backlog. A story taken out of a sprint goes back to the top.

## Dependencies

A story can depend on one other story of the project, never on itself or on a story that depends on it. The
dependency keeps the plan in order:

- a story stays after its dependency in the backlog and in a sprint;
- an accepted story cannot depend on a suggested one, and a story cannot be accepted before its dependency;
- a story is planned only in the sprint of its dependency or a later one, unless the dependency is done; this
  also holds when you pick the dependency of a story that is already in a sprint;
- a story cannot be unplanned while a story that depends on it is planned in the same sprint or a later one;
- deleting a story removes it from the stories that depend on it.

## Story menu

The menu in the details panel offers what your role allows for the story's current state:

- **Accept**, **Return to sandbox**, **Delete**. Returning a story to the sandbox clears its effort, and is
  refused while a story that depends on it is already accepted. Deleting a story also deletes its tasks,
  acceptance tests and comments, and cannot be undone.
- **Turn into feature** (Product Owner, suggested stories): the story becomes a new feature with its texts,
  value, tags and comments.
- **Turn into urgent task** (Product Owner, suggested stories): the story becomes an urgent task of the current
  sprint, with its comments. There must be a sprint in progress.
- **Split** (Product Owner, up to Estimated): enter 2 to 10 names. The story keeps the first one, the others
  become new stories placed right after it, and the effort and value are shared between them.
- **Copy** (team): creates a story with the same fields, tags and acceptance tests, named after the original
  with `_1`, `_2`... Comments and tasks are not copied.

## Several stories at once

Ctrl+click (Cmd+click on macOS) adds a story to the selection or removes it, Shift+click adds a range. With two
stories or more selected, the details panel lets you accept them all, set their feature, add a tag or delete them.
An action only appears when it is allowed for every selected story.

## Acceptance tests

Acceptance tests are on the **Tests** tab of a story. A test is To check, Failed or Success. You can only mark it
Failed or Success while the story is in progress, and marking the story done sets all its tests to Success.
