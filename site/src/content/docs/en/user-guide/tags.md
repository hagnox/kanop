---
title: Tags
description: The tag catalogue of a project and of the instance, its colours, and what archiving and deleting a tag do.
---

Stories, tasks and features take their tags from a catalogue in two parts: the global tags, which every project
can use and administrators manage, and the tags of each project, which its Product Owner and Scrum Master manage.
How to tag an item is described in [Details panel](/en/user-guide/details/#tags).

## Project tags

The project's tags are in **Project settings → Tags**. Only the Product Owner and the Scrum Master see this
section. The global tags are listed below the project's own, without buttons: the project uses them but cannot
change them.

![Tags section of Project settings: four project tags, one archived, and two global tags below](../../../../assets/screenshots/en/light/tags.png)

**New tag** asks for a name, one of the twelve colours of the palette, and an optional description. The name must
be unique in the project and cannot be the name of a global tag, whatever its case.

The pencil button edits a tag. Renaming or recolouring it changes it on every item at once. The form also has an
**Archived** switch: an archived tag stays on the items that carry it, crossed out in the list, but is no longer
offered when tagging. Turn the switch off to offer it again.

## Delete a tag

The bin button deletes a tag after a confirmation that gives the number of stories, tasks and features carrying
it. Deleting removes the tag from all of them and cannot be undone.

:::tip
To retire a tag without touching the items that already carry it, archive it instead of deleting it.
:::

![Confirmation before deleting a tag: 7 stories, 3 tasks and 1 feature will lose it](../../../../assets/screenshots/en/light/tags-delete.png)

## Global tags

Administrators manage the global tags in **Settings → Instance → Tags**. The page works like the project section:
create, edit, archive and delete, with the same confirmation. A global tag cannot take the name of a tag a project
already has; the error says how many projects use that name.

Tags, actors and story templates can also be managed from the [REST API](/en/api/rest/), the
[MCP tools](/en/api/mcp/#tools) and the [command line](/en/api/cli/).
