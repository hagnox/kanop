---
title: Story templates
description: Templates that hold story defaults and a task list, and create the tasks of a story in one click.
---

If every defect needs the same three tasks, add "Reproduce", "Fix" and "Add a regression test" to a
story template. The template stores the tasks in order, along with a story type, description and colour.
You can generate the tasks from the template on other stories in the same Scrum or Kanban project.

## Edit templates

Templates are in **Project settings → Templates**. The Product Owner and the Scrum Master create, edit and delete
them; the other members can read them and unfold their tasks.

**New template** opens the form:

- **Name**: up to 100 characters, unique in the project, ignoring case.
- **Story type**, **Story description** and **Story color**: optional, given to the stories created from the
  template. A colour picked in the story form wins over the template's.
- **Tasks**, up to 50: a name, and optionally an estimation in hours, a colour that fills the task cards and a
  description. When the project has [linked repositories](/en/user-guide/repositories/), a task can also name
  the repository where **Create branches** puts the story branch.

Reorder the tasks by dragging them or with their up and down buttons. Deleting a template keeps the stories
created from it and their tasks.

## Create a story from a template

When the project has templates, the **New story** dialog has a **Story template** field. Picking one sets the
story type, fills the description if it is empty and lists the tasks to come. The story is created with those
tasks and remembers its template. A stakeholder cannot create tasks, so their story comes without them.

## Generate tasks on a story

The **Tasks** tab of a story has a **Story template** field and a **Generate tasks** button. The field starts on
the template the story was created from. **Generate tasks...** in the story menu opens the same tab.

Kanop creates tasks in template order. It skips any task whose name already appears on the story,
ignoring case and leading or trailing spaces, so generating twice adds nothing. A message shows the result, for example
"4 tasks created, 1 skipped."

Anyone who can create tasks on the story can generate them: the Product Owner, the Scrum Master and the team
members. In a Scrum project the tasks of a planned story join its sprint; in a Kanban project they belong to
the story only.

Tags, actors and story templates can also be managed from the [REST API](/en/api/rest/), the
[MCP tools](/en/api/mcp/#tools) and the [command line](/en/api/cli/).
