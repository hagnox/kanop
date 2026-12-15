// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.StoryFollowerService;

@Component
@RequiredArgsConstructor
public class FollowTools {

    private final ToolSupport support;
    private final StoryFollowerService followers;

    @McpTool(name = "list_story_followers",
            description = "List the users following a story, with their count and whether the current user follows it.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listStoryFollowers(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> followers.list(projectId, storyId));
    }

    @McpTool(name = "follow_story",
            description = "Follow a story: the current user gets an email when it is commented or changes state.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object followStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> followers.follow(projectId, storyId));
    }

    @McpTool(name = "unfollow_story", description = "Stop following a story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object unfollowStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> followers.unfollow(projectId, storyId));
    }
}
