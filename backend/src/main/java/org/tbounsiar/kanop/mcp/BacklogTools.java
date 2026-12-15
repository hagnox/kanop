// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.math.BigDecimal;
import java.util.List;
import org.tbounsiar.kanop.api.dto.AcceptanceTestDto;
import org.tbounsiar.kanop.api.dto.AcceptanceTestRequest;
import org.tbounsiar.kanop.api.dto.AcceptanceTestStateRequest;
import org.tbounsiar.kanop.api.dto.EstimateRequest;
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.dto.FeatureRequest;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.service.AcceptanceTestService;
import org.tbounsiar.kanop.api.service.FeatureService;
import org.tbounsiar.kanop.api.service.StoryService;
import org.tbounsiar.kanop.api.service.StoryService.Bucket;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class BacklogTools {

    private static final String ACTORS_HELP = "Numeric ids of the actors the story is written for (list_actors)";

    private final ToolSupport support;
    private final FeatureService features;
    private final StoryService stories;
    private final AcceptanceTestService acceptanceTests;

    @McpTool(name = "list_features", description = "List the features of a project ordered by rank.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listFeatures(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> features.list(projectId));
    }

    @McpTool(name = "create_feature", description = "Create a feature in a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Feature name, up to 100 characters") String name,
            @McpToolParam(description = "Description", required = false) String description,
            @McpToolParam(description = "Notes", required = false) String notes,
            @McpToolParam(description = "Color as #rrggbb", required = false) String color,
            @McpToolParam(description = "Business value, 0 or more", required = false) Integer businessValue,
            @McpToolParam(description = "Feature type", required = false) FeatureType type,
            @McpToolParam(description = "Numeric id of the release", required = false) Long releaseId,
            @McpToolParam(description = "Tag names from the catalogue (list_tags), up to 20; omit to keep the current tags", required = false) List<String> tags) {
        return support.call(() -> features.create(projectId, support.validated(new FeatureRequest(name, description, notes, color, businessValue, type, releaseId, tags))));
    }

    @McpTool(name = "update_feature", description = "Partially update a feature: only the given fields change. An empty string clears a text field, releaseId 0 removes the release.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the feature") Long featureId,
            @McpToolParam(description = "Feature name, up to 100 characters; omit to keep", required = false) String name,
            @McpToolParam(description = "Description; omit to keep, empty string to clear", required = false) String description,
            @McpToolParam(description = "Notes; omit to keep, empty string to clear", required = false) String notes,
            @McpToolParam(description = "Color as #rrggbb; omit to keep", required = false) String color,
            @McpToolParam(description = "Business value, 0 or more; omit to keep", required = false) Integer businessValue,
            @McpToolParam(description = "Feature type; omit to keep", required = false) FeatureType type,
            @McpToolParam(description = "Numeric id of the release; omit to keep, 0 to remove", required = false) Long releaseId,
            @McpToolParam(description = "Tag names from the catalogue (list_tags), up to 20; omit to keep the current tags", required = false) List<String> tags) {
        return support.call(() -> {
            FeatureDto current = features.get(projectId, featureId);
            return features.update(projectId, featureId, support.validated(new FeatureRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(description, current.description()),
                    ToolSupport.text(notes, current.notes()), ToolSupport.keep(color, current.color()),
                    ToolSupport.keep(businessValue, current.businessValue()), ToolSupport.keep(type, current.type()),
                    ToolSupport.zeroClears(releaseId, current.releaseId()), tags)));
        });
    }

    @McpTool(name = "delete_feature", description = "Destructive: delete a feature; fails while it still has open stories.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the feature") Long featureId) {
        return support.run(() -> features.delete(projectId, featureId));
    }

    @McpTool(name = "get_feature", description = "Get one feature by id, with its story counters.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the feature") Long featureId) {
        return support.call(() -> features.get(projectId, featureId));
    }

    @McpTool(name = "rank_feature", description = "Move a feature to a rank (1 is the top) among the features of the project; returns the features in their new order.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object rankFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the feature") Long featureId,
            @McpToolParam(description = "Target rank, at least 1") Integer rank) {
        return support.call(() -> features.rank(projectId, featureId, support.validated(new RankRequest(rank)).rank()));
    }

    @McpTool(name = "mark_feature_done", description = "Mark a feature as done; fails while it still has stories that are not done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object markFeatureDone(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the feature") Long featureId) {
        return support.call(() -> features.markDone(projectId, featureId));
    }

    @McpTool(name = "reopen_feature", description = "Reopen a done feature.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object reopenFeature(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the feature") Long featureId) {
        return support.call(() -> features.reopen(projectId, featureId));
    }

    @McpTool(name = "list_stories", description = "List the stories of a project ordered by rank, optionally filtered.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listStories(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "SANDBOX or BACKLOG", required = false) Bucket bucket,
            @McpToolParam(description = "Only stories planned in this sprint", required = false) Long sprintId,
            @McpToolParam(description = "Only stories of this feature", required = false) Long featureId,
            @McpToolParam(description = "Only stories in this state", required = false) StoryState state,
            @McpToolParam(description = "Only stories carrying this tag (case-insensitive)", required = false) String tag,
            @McpToolParam(description = "Only stories linked to this actor (list_actors)", required = false) Long actorId) {
        return support.call(() -> stories.list(projectId, bucket, sprintId, featureId, state, tag, actorId));
    }

    @McpTool(name = "get_story", description = "Get one story by id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> stories.get(projectId, storyId));
    }

    @McpTool(name = "create_story", description = "Create a story in the sandbox of a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Story name, up to 100 characters") String name,
            @McpToolParam(description = "Description", required = false) String description,
            @McpToolParam(description = "Notes", required = false) String notes,
            @McpToolParam(description = "Story type; may be omitted when the template defines one", required = false) StoryType type,
            @McpToolParam(description = "Numeric id of the feature", required = false) Long featureId,
            @McpToolParam(description = "Numeric id of the story this one depends on", required = false) Long dependsOnId,
            @McpToolParam(description = "Business value, 0 or more", required = false) Integer businessValue,
            @McpToolParam(description = "Origin", required = false) String origin,
            @McpToolParam(description = "Affected version", required = false) String affectVersion,
            @McpToolParam(description = "Tag names from the catalogue (list_tags), up to 20; omit to keep the current tags", required = false) List<String> tags,
            @McpToolParam(description = "Numeric id of a story template: fills the empty type, description and color and creates its tasks when allowed", required = false) Long templateId,
            @McpToolParam(description = "Own color of the story as #rrggbb; omit to take the template's, empty string for none", required = false) String color,
            @McpToolParam(description = ACTORS_HELP, required = false) List<Long> actorIds) {
        return support.call(() -> stories.create(projectId, support.validated(new StoryRequest(name, description, notes, type, featureId, dependsOnId, businessValue, origin, affectVersion, tags, templateId, color, actorIds))));
    }

    @McpTool(name = "update_story", description = "Partially update a story: only the given fields change. An empty string clears a text field or the color, featureId or dependsOnId 0 removes the link.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Story name, up to 100 characters; omit to keep", required = false) String name,
            @McpToolParam(description = "Description; omit to keep, empty string to clear", required = false) String description,
            @McpToolParam(description = "Notes; omit to keep, empty string to clear", required = false) String notes,
            @McpToolParam(description = "Story type; omit to keep", required = false) StoryType type,
            @McpToolParam(description = "Numeric id of the feature; omit to keep, 0 to remove", required = false) Long featureId,
            @McpToolParam(description = "Numeric id of the story this one depends on; omit to keep, 0 to remove", required = false) Long dependsOnId,
            @McpToolParam(description = "Business value, 0 or more; omit to keep", required = false) Integer businessValue,
            @McpToolParam(description = "Origin; omit to keep, empty string to clear", required = false) String origin,
            @McpToolParam(description = "Affected version; omit to keep, empty string to clear", required = false) String affectVersion,
            @McpToolParam(description = "Tag names from the catalogue (list_tags), up to 20; omit to keep the current tags", required = false) List<String> tags,
            @McpToolParam(description = "Own color of the story as #rrggbb; omit to keep, empty string to clear", required = false) String color,
            @McpToolParam(description = ACTORS_HELP + "; omit to keep, empty list to remove them all", required = false) List<Long> actorIds) {
        return support.call(() -> {
            StoryDto current = stories.get(projectId, storyId);
            return stories.update(projectId, storyId, support.validated(new StoryRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(description, current.description()),
                    ToolSupport.text(notes, current.notes()), ToolSupport.keep(type, current.type()),
                    ToolSupport.zeroClears(featureId, current.featureId()), ToolSupport.zeroClears(dependsOnId, current.dependsOnId()),
                    ToolSupport.keep(businessValue, current.businessValue()),
                    ToolSupport.text(origin, current.origin()), ToolSupport.text(affectVersion, current.affectVersion()),
                    tags, null, color, actorIds)));
        });
    }

    @McpTool(name = "delete_story", description = "Destructive: delete a story with its tasks and acceptance tests.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.run(() -> stories.delete(projectId, storyId));
    }

    @McpTool(name = "accept_story", description = "Accept a sandbox story into the product backlog.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object acceptStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> stories.accept(projectId, storyId));
    }

    @McpTool(name = "return_story_to_sandbox", description = "Move an accepted story back to the sandbox.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object returnStoryToSandbox(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> stories.returnToSandbox(projectId, storyId));
    }

    @McpTool(name = "estimate_story", description = "Set the effort estimate of a story (0 to 999.99, empty clears it).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object estimateStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Effort points", required = false) BigDecimal effort) {
        return support.call(() -> stories.estimate(projectId, storyId, support.validated(new EstimateRequest(effort)).effort()));
    }

    @McpTool(name = "rank_story", description = "Move a story to a rank (1 is the top) in the backlog.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object rankStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Target rank, at least 1") Integer rank) {
        return support.call(() -> stories.rank(projectId, storyId, support.validated(new RankRequest(rank)).rank()));
    }

    @McpTool(name = "list_acceptance_tests", description = "List the acceptance tests of a story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listAcceptanceTests(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> acceptanceTests.list(projectId, storyId));
    }

    @McpTool(name = "get_acceptance_test", description = "Get one acceptance test of a story by its id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getAcceptanceTest(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the acceptance test") Long acceptanceTestId) {
        return support.call(() -> acceptanceTests.get(projectId, storyId, acceptanceTestId));
    }

    @McpTool(name = "create_acceptance_test", description = "Create an acceptance test on a story.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createAcceptanceTest(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Acceptance test name, up to 255 characters") String name,
            @McpToolParam(description = "Description", required = false) String description) {
        return support.call(() -> acceptanceTests.create(projectId, storyId, support.validated(new AcceptanceTestRequest(name, description))));
    }

    @McpTool(name = "update_acceptance_test_state", description = "Set the state of an acceptance test (TOCHECK, FAILED, SUCCESS).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateAcceptanceTestState(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the acceptance test") Long acceptanceTestId,
            @McpToolParam(description = "New state") AcceptanceTestState state) {
        return support.call(() -> acceptanceTests.setState(projectId, storyId, acceptanceTestId, support.validated(new AcceptanceTestStateRequest(state)).state()));
    }

    @McpTool(name = "update_acceptance_test", description = "Partially update the name or description of an acceptance test: only the given fields change, an empty description clears it. Refused once the story is done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateAcceptanceTest(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the acceptance test") Long acceptanceTestId,
            @McpToolParam(description = "Name, up to 255 characters; omit to keep", required = false) String name,
            @McpToolParam(description = "Description; omit to keep, empty string to clear", required = false) String description) {
        return support.call(() -> {
            AcceptanceTestDto current = acceptanceTests.get(projectId, storyId, acceptanceTestId);
            return acceptanceTests.update(projectId, storyId, acceptanceTestId, support.validated(new AcceptanceTestRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(description, current.description()))));
        });
    }

    @McpTool(name = "rank_acceptance_test", description = "Move an acceptance test to a rank (1 is the top) in its story; returns the tests in their new order.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object rankAcceptanceTest(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the acceptance test") Long acceptanceTestId,
            @McpToolParam(description = "Target rank, at least 1") Integer rank) {
        return support.call(() -> acceptanceTests.rank(projectId, storyId, acceptanceTestId, support.validated(new RankRequest(rank)).rank()));
    }

    @McpTool(name = "delete_acceptance_test", description = "Destructive: delete an acceptance test. Refused once the story is done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteAcceptanceTest(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the acceptance test") Long acceptanceTestId) {
        return support.run(() -> acceptanceTests.delete(projectId, storyId, acceptanceTestId));
    }
}
