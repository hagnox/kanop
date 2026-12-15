// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.TagDto;
import org.tbounsiar.kanop.api.dto.TagRequest;
import org.tbounsiar.kanop.api.service.TagService;

/** The tag catalogue: with a projectId the project's tags (and the global ones), without it the global tags. */
@Component
@RequiredArgsConstructor
public class TagTools {

    private static final String PROJECT_HELP =
            "Numeric id of the project for a project tag; omit for a global tag (administrators)";
    private static final String COLOR_HELP =
            "Colour #rrggbb from the fixed tag palette; any other colour is refused with the list of allowed ones";

    private final ToolSupport support;
    private final TagService tags;

    @McpTool(name = "list_tags",
            description = "List the tag catalogue: with a projectId the global tags and the project's tags (project members), without it the global tags only (administrators). Each tag is {id, name, color, description, scope GLOBAL|PROJECT, projectId, archived}; archived tags are left out unless asked.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listTags(
            @McpToolParam(description = "Numeric id of the project; omit to list the global tags (administrators)", required = false) Long projectId,
            @McpToolParam(description = "Only tags starting with this text (case-insensitive)", required = false) String term,
            @McpToolParam(description = "Include archived tags (default false)", required = false) Boolean includeArchived) {
        boolean archived = Boolean.TRUE.equals(includeArchived);
        return support.call(() -> projectId == null ? tags.listGlobal(term, archived)
                : tags.list(projectId, term, archived));
    }

    @McpTool(name = "get_tag_usage",
            description = "Count the stories, tasks and features carrying a tag, i.e. what deleting it would remove. Project tags: Product Owner or Scrum Master; global tags: administrators, counted over every project. Returns {stories, tasks, features}.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getTagUsage(
            @McpToolParam(description = "Numeric id of the tag") Long tagId,
            @McpToolParam(description = PROJECT_HELP, required = false) Long projectId) {
        return support.call(() -> projectId == null ? tags.globalUsage(tagId) : tags.usage(projectId, tagId));
    }

    @McpTool(name = "create_tag",
            description = "Create a tag: a project tag (Product Owner or Scrum Master) or, without projectId, a global tag (administrators). Names are unique ignoring case among the global tags and the project's tags.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createTag(
            @McpToolParam(description = PROJECT_HELP, required = false) Long projectId,
            @McpToolParam(description = "Tag name, up to 50 characters") String name,
            @McpToolParam(description = COLOR_HELP) String color,
            @McpToolParam(description = "Description, up to 500 characters", required = false) String description) {
        return support.call(() -> {
            TagRequest request = support.validated(new TagRequest(name, color, description, false));
            return projectId == null ? tags.createGlobal(request) : tags.create(projectId, request);
        });
    }

    @McpTool(name = "update_tag",
            description = "Partially update a tag (rename, recolour, describe, archive): only the given fields change, and every item carrying the tag shows the change. An archived tag stays on its items but can no longer be added. Same rights as create_tag.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateTag(
            @McpToolParam(description = "Numeric id of the tag") Long tagId,
            @McpToolParam(description = PROJECT_HELP, required = false) Long projectId,
            @McpToolParam(description = "New name; omit to keep", required = false) String name,
            @McpToolParam(description = COLOR_HELP + "; omit to keep", required = false) String color,
            @McpToolParam(description = "Description; omit to keep, empty string to clear", required = false) String description,
            @McpToolParam(description = "Archived; omit to keep", required = false) Boolean archived) {
        return support.call(() -> {
            TagDto current = projectId == null ? tags.getGlobal(tagId) : tags.get(projectId, tagId);
            TagRequest request = support.validated(new TagRequest(ToolSupport.keep(name, current.name()),
                    ToolSupport.keep(color, current.color()), ToolSupport.text(description, current.description()),
                    ToolSupport.keep(archived, current.archived())));
            return projectId == null ? tags.updateGlobal(tagId, request) : tags.update(projectId, tagId, request);
        });
    }

    @McpTool(name = "delete_tag",
            description = "Destructive: delete a tag and remove it from every story, task and feature carrying it (get_tag_usage gives the count). Same rights as create_tag.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteTag(
            @McpToolParam(description = "Numeric id of the tag") Long tagId,
            @McpToolParam(description = PROJECT_HELP, required = false) Long projectId) {
        return support.run(() -> {
            if (projectId == null) {
                tags.deleteGlobal(tagId);
            } else {
                tags.delete(projectId, tagId);
            }
        });
    }
}
