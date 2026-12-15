---
title: Actors
description: The people a project's stories are written for, how a story names them, and the backlog filter by actor.
---

An actor represents someone who uses the product. In the Peetic sample project, the actors are Pet owner
and Administrator. Link stories to their actors to see, for example, all the stories for pet owners
in the backlog.

## Manage the actors

The actors are in **Project settings → Actors**. Every member sees the list and the number of stories that name
each actor. The Product Owner and the Scrum Master add, rename and delete them.

![Actors section of Project settings: three actors with their number of stories](../../../../assets/screenshots/en/light/actors.png)

An actor's name is unique in the project, whatever its case: Administrator and administrator are the same actor.
Renaming an actor renames it on every story at once, since a story holds a link to the actor, not its name.
Deleting an actor asks first and says how many stories name it. The stories stay and only lose the link; their
description does not change.

## Name the actors of a story

The story details and the **New story** dialog have an **Actors** field under the description. It offers the
actors of the project only. A story names up to 20 actors.

**Start with "As ..."**, above the field, lists the actors. Pick one: Kanop writes "As Pet owner, I want " into
the description, on a new line when it already has text, and adds the actor to the field. Finish the sentence,
then save.

A member who may not edit the story sees its actors but cannot change them.

## Filter the backlog by actor

When the project has actors, the backlog bar has an **Actor** filter. It keeps the stories that name the chosen
actor and works with the other filters. A [saved filter](/en/user-guide/backlog/) keeps the actor too.

In Project settings, the number of stories of an actor is a link: it opens the backlog on **All**, filtered on
that actor.

Tags, actors and story templates can also be managed from the [REST API](/en/api/rest/), the
[MCP tools](/en/api/mcp/#tools) and the [command line](/en/api/cli/).
