// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.SavedFilterDto;
import org.tbounsiar.kanop.api.dto.SavedFilterRequest;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.service.SavedFilterService;

@Component
@RequiredArgsConstructor
public class SavedFilterTools {

    private static final String SHARED_HELP = "true shares it with every reader of the project (Product Owner or Scrum Master only), false keeps it private to its owner";

    private final ToolSupport support;
    private final SavedFilterService filters;

    @McpTool(name = "list_saved_filters",
            description = "List the saved backlog filters of a project the caller sees: the shared ones and their own private ones, with their criteria.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listSavedFilters(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> filters.list(projectId));
    }

    @McpTool(name = "get_saved_filter", description = "Get one saved backlog filter by id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getSavedFilter(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the saved filter") Long filterId) {
        return support.call(() -> filters.get(projectId, filterId));
    }

    @McpTool(name = "create_saved_filter",
            description = "Save a backlog filter under a name, private by default. The name is unique among the filters the caller sees, ignoring case.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createSavedFilter(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Filter name, up to 100 characters") String name,
            @McpToolParam(description = SHARED_HELP, required = false) Boolean shared,
            @McpToolParam(description = "Text the story name, reference or description contains", required = false) String search,
            @McpToolParam(description = "Numeric id of a feature of the project", required = false) Long featureId,
            @McpToolParam(description = "Story type", required = false) StoryType storyType,
            @McpToolParam(description = "Tag name of the catalogue", required = false) String tag,
            @McpToolParam(description = "Ids of the users who created the stories", required = false) List<Long> creatorIds,
            @McpToolParam(description = "Numeric id of an actor of the project (list_actors)", required = false) Long actorId) {
        return support.call(() -> filters.create(projectId, support.validated(
                new SavedFilterRequest(name, shared, search, featureId, storyType, tag, creatorIds, actorId))));
    }

    @McpTool(name = "update_saved_filter",
            description = "Partially update a saved backlog filter (its owner, or a Product Owner or Scrum Master for a shared one): only the given fields change. An empty string clears the search or the tag, featureId 0 removes the feature, actorId 0 removes the actor, an empty creatorIds list clears the creators.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateSavedFilter(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the saved filter") Long filterId,
            @McpToolParam(description = "Filter name; omit to keep", required = false) String name,
            @McpToolParam(description = SHARED_HELP + "; omit to keep", required = false) Boolean shared,
            @McpToolParam(description = "Search text; omit to keep, empty string to clear", required = false) String search,
            @McpToolParam(description = "Feature id; omit to keep, 0 to remove", required = false) Long featureId,
            @McpToolParam(description = "Story type; omit to keep", required = false) StoryType storyType,
            @McpToolParam(description = "Tag; omit to keep, empty string to clear", required = false) String tag,
            @McpToolParam(description = "Creator ids; omit to keep, empty list to clear", required = false) List<Long> creatorIds,
            @McpToolParam(description = "Actor id; omit to keep, 0 to remove", required = false) Long actorId) {
        return support.call(() -> {
            SavedFilterDto current = filters.get(projectId, filterId);
            return filters.update(projectId, filterId, support.validated(new SavedFilterRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.keep(shared, current.shared()),
                    ToolSupport.text(search, current.search()), ToolSupport.zeroClears(featureId, current.featureId()),
                    ToolSupport.keep(storyType, current.storyType()), ToolSupport.text(tag, current.tag()),
                    ToolSupport.keep(creatorIds, current.creatorIds()),
                    ToolSupport.zeroClears(actorId, current.actorId()))));
        });
    }

    @McpTool(name = "delete_saved_filter",
            description = "Destructive: delete a saved backlog filter. The stories it matched are not touched.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteSavedFilter(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the saved filter") Long filterId) {
        return support.run(() -> filters.delete(projectId, filterId));
    }
}
