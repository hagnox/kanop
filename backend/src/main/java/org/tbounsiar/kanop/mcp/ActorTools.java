// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ActorRequest;
import org.tbounsiar.kanop.api.service.ActorService;

/** The actors (personas) of a project, linked to stories through the actorIds of create_story and update_story. */
@Component
@RequiredArgsConstructor
public class ActorTools {

    private static final String PROJECT_HELP = "Numeric id of the project";
    private static final String NAME_HELP = "Actor name, up to 100 characters, unique in the project ignoring case";

    private final ToolSupport support;
    private final ActorService actors;

    @McpTool(name = "list_actors",
            description = "List the actors (personas) of a project by name. Each actor is {id, uid, name, storyCount}.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listActors(@McpToolParam(description = PROJECT_HELP) Long projectId) {
        return support.call(() -> actors.list(projectId));
    }

    @McpTool(name = "get_actor", description = "Get one actor of a project with the number of its stories.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getActor(
            @McpToolParam(description = PROJECT_HELP) Long projectId,
            @McpToolParam(description = "Numeric id of the actor") Long actorId) {
        return support.call(() -> actors.get(projectId, actorId));
    }

    @McpTool(name = "create_actor", description = "Create an actor in a project (Product Owner or Scrum Master).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createActor(
            @McpToolParam(description = PROJECT_HELP) Long projectId,
            @McpToolParam(description = NAME_HELP) String name) {
        return support.call(() -> actors.create(projectId, support.validated(new ActorRequest(name))));
    }

    @McpTool(name = "update_actor",
            description = "Rename an actor (Product Owner or Scrum Master); its stories show the new name.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateActor(
            @McpToolParam(description = PROJECT_HELP) Long projectId,
            @McpToolParam(description = "Numeric id of the actor") Long actorId,
            @McpToolParam(description = NAME_HELP) String name) {
        return support.call(() -> actors.update(projectId, actorId, support.validated(new ActorRequest(name))));
    }

    @McpTool(name = "delete_actor",
            description = "Destructive: delete an actor (Product Owner or Scrum Master). Its stories stay and lose the link to it.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteActor(
            @McpToolParam(description = PROJECT_HELP) Long projectId,
            @McpToolParam(description = "Numeric id of the actor") Long actorId) {
        return support.run(() -> actors.delete(projectId, actorId));
    }
}
