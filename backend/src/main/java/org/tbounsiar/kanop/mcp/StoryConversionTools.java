// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.SplitRequest;
import org.tbounsiar.kanop.api.service.StoryConversionService;

@Component
@RequiredArgsConstructor
public class StoryConversionTools {

    private final ToolSupport support;
    private final StoryConversionService conversions;

    @McpTool(name = "copy_story",
            description = "Copy a story into the sandbox as name_1, with its tags and acceptance tests.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object copyStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> conversions.copy(projectId, storyId));
    }

    @McpTool(name = "split_story",
            description = "Split a story not yet planned: it takes the first name, a new story is created for each other name, sharing its effort and value.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object splitStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "2 to 10 story names, the first one renames the story") List<String> names) {
        return support.call(() -> conversions.split(projectId, storyId, support.validated(new SplitRequest(names))));
    }

    @McpTool(name = "turn_story_into_feature",
            description = "Destructive: turn a sandbox story into a feature (texts, value, tags and comments kept) and delete the story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object turnIntoFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> conversions.turnIntoFeature(projectId, storyId));
    }

    @McpTool(name = "turn_story_into_task",
            description = "Destructive: turn a sandbox story into an urgent task of the running sprint (comments kept) and delete the story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object turnIntoTask(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> conversions.turnIntoTask(projectId, storyId));
    }
}
