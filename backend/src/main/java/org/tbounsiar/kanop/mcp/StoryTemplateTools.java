// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ApplyTemplateRequest;
import org.tbounsiar.kanop.api.dto.StoryTemplateDto;
import org.tbounsiar.kanop.api.dto.StoryTemplateRequest;
import org.tbounsiar.kanop.api.dto.StoryTemplateTaskRequest;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.service.StoryTemplateService;

@Component
@RequiredArgsConstructor
public class StoryTemplateTools {

    private static final String TASKS_HELP = "Complete ordered task list, each {name, description?, estimation?, color? (#rrggbb), repositoryId? (a linked repository where create_story_branches puts its branch)}";

    private final ToolSupport support;
    private final StoryTemplateService templates;

    @McpTool(name = "list_story_templates",
            description = "List the story templates of a project with their ordered task lists.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listStoryTemplates(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> templates.list(projectId));
    }

    @McpTool(name = "get_story_template", description = "Get one story template by id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getStoryTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story template") Long templateId) {
        return support.call(() -> templates.get(projectId, templateId));
    }

    @McpTool(name = "create_story_template",
            description = "Create a story template (Product Owner or Scrum Master). The name is unique in the project, ignoring case.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createStoryTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Template name, up to 100 characters") String name,
            @McpToolParam(description = "Description copied into the stories created from the template", required = false) String description,
            @McpToolParam(description = "Story type given to the stories created from the template", required = false) StoryType storyType,
            @McpToolParam(description = TASKS_HELP, required = false) List<Map<String, Object>> tasks,
            @McpToolParam(description = "Color as #rrggbb given to the stories created from the template", required = false) String color) {
        return support.call(() -> templates.create(projectId,
                support.validated(new StoryTemplateRequest(name, description, storyType, taskRequests(tasks), color))));
    }

    @McpTool(name = "update_story_template",
            description = "Partially update a story template: only the given fields change. An empty string clears the description or the color; a given task list replaces the whole previous list.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateStoryTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story template") Long templateId,
            @McpToolParam(description = "Template name; omit to keep", required = false) String name,
            @McpToolParam(description = "Description; omit to keep, empty string to clear", required = false) String description,
            @McpToolParam(description = "Story type; omit to keep", required = false) StoryType storyType,
            @McpToolParam(description = TASKS_HELP + "; omit to keep the current tasks", required = false) List<Map<String, Object>> tasks,
            @McpToolParam(description = "Story color as #rrggbb; omit to keep, empty string to clear", required = false) String color) {
        return support.call(() -> {
            StoryTemplateDto current = templates.get(projectId, templateId);
            List<StoryTemplateTaskRequest> kept = tasks != null ? taskRequests(tasks) : current.tasks().stream()
                    .map(task -> new StoryTemplateTaskRequest(task.name(), task.description(), task.estimation(),
                            task.color(), task.repositoryId()))
                    .toList();
            return templates.update(projectId, templateId, support.validated(new StoryTemplateRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(description, current.description()),
                    ToolSupport.keep(storyType, current.storyType()), kept, color)));
        });
    }

    @McpTool(name = "delete_story_template",
            description = "Destructive: delete a story template. Stories created from it are kept.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteStoryTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story template") Long templateId) {
        return support.run(() -> templates.delete(projectId, templateId));
    }

    @McpTool(name = "apply_story_template",
            description = "Create the tasks of a story template on a story. Template tasks whose name already exists on the story are skipped. Returns {created, skipped}.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object applyStoryTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the story template") Long templateId) {
        return support.call(() -> templates.apply(projectId, storyId,
                support.validated(new ApplyTemplateRequest(templateId))));
    }

    // A schema generated from the record would make its optional fields required, so tasks arrive as plain maps.
    private static List<StoryTemplateTaskRequest> taskRequests(List<Map<String, Object>> tasks) {
        if (tasks == null) {
            return null;
        }
        return tasks.stream().map(task -> new StoryTemplateTaskRequest(text(task.get("name")),
                text(task.get("description")), task.get("estimation") == null ? null
                        : new BigDecimal(String.valueOf(task.get("estimation"))),
                text(task.get("color")), task.get("repositoryId") == null ? null
                        : Long.valueOf(String.valueOf(task.get("repositoryId"))))).toList();
    }

    private static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
