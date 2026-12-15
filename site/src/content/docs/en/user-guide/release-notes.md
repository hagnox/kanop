---
title: Release notes
description: Generate the notes of a sprint or a release from its done stories, and write the notes templates.
---

Kanop writes release notes from the done stories of a sprint or a release, using a notes template in Markdown
or HTML, ready to paste into your changelog or the announcement of a version.

## Generate notes

**Generate notes** is in the "..." menu of a release and of a sprint. The dialog uses the first template; pick
another one to see its result. Sprint notes list the done stories of the sprint in rank order, release notes
those of every sprint of the release. **Copy** puts the text in the clipboard, **Download** saves a `.md` or
`.html` file named after the project and the release or sprint. Every member can generate notes, stakeholders
included.

![Notes of a release generated with the Markdown template](../../../../assets/screenshots/en/light/generate-notes.png)

## Notes templates

Templates are in **Project settings → Notes templates**. A new project has two, Release notes (Markdown) and
Release notes (HTML), each with a New features section for user stories and a Bug fixes section for defects. The
Product Owner and the Scrum Master create, edit and delete templates; the other members can open and read
them. When the project has no template, the **Generate notes** dialog says so and links the Product Owner and
the Scrum Master to this page.

![Notes templates page with the Markdown template open in the editor](../../../../assets/screenshots/en/light/notes-templates.png)

A template has:

- a name, unique in the project;
- a format, Markdown or HTML, which decides how values are escaped and the extension of the file;
- a header and a footer, written before and after the sections;
- up to 20 sections, in order. Drag their grip, or use the up and down buttons, to reorder them.

A section lists the done stories of one story type, or of **All types**, that carry one of its tags; a section
without tags takes every story. It writes one line per story between its own header and footer, and is left
out when no story matches. The line is a template itself, built from these placeholders:

| Placeholder | Value |
| --- | --- |
| `{project.key}`, `{project.name}` | Project key and name |
| `{release.name}`, `{release.startDate}`, `{release.endDate}` | Release of the notes, or of the sprint |
| `{sprint.number}`, `{sprint.goal}`, `{sprint.startDate}`, `{sprint.endDate}` | Sprint of the notes; empty in release notes |
| `{sprint.deliveredVersion}` | Delivered version of the sprint; empty in release notes |
| `{story.ref}`, `{story.uid}` | Story reference (`SHOP-12`) and number (`12`), in a line only |
| `{story.name}`, `{story.type}`, `{story.effort}` | Story name, type and points, in a line only |
| `{story.url}` | Address of the story in Kanop, in a line only |
| `{story.feature}`, `{story.sprint}` | Feature name and sprint of the story, in a line only |

Values are escaped for the format, so a story name cannot break the Markdown or the HTML. A placeholder Kanop
does not know stays as typed.

Templates and notes are also available through the [REST API](/en/api/rest/) and the
[MCP tools](/en/api/mcp/) `generate_sprint_notes` and `generate_release_notes`.
