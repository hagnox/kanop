// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.tbounsiar.kanop.api.dto.AutoPlanRequest;
import org.tbounsiar.kanop.api.dto.PlanRequest;
import org.tbounsiar.kanop.api.dto.ReleaseDto;
import org.tbounsiar.kanop.api.dto.ReleaseRequest;
import org.tbounsiar.kanop.api.dto.SprintDto;
import org.tbounsiar.kanop.api.dto.SprintGenerateRequest;
import org.tbounsiar.kanop.api.dto.SprintRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.service.ReleaseService;
import org.tbounsiar.kanop.api.service.SprintService;
import org.tbounsiar.kanop.api.service.StoryPlanningService;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PlanningTools {

    private final ToolSupport support;
    private final ReleaseService releases;
    private final SprintService sprints;
    private final StoryPlanningService planning;

    @McpTool(name = "list_releases", description = "List the releases of a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listReleases(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> releases.list(projectId));
    }

    @McpTool(name = "create_release", description = "Create a release; dates must not overlap another release.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Release name, up to 100 characters") String name,
            @McpToolParam(description = "Vision", required = false) String vision,
            @McpToolParam(description = "Start date (yyyy-MM-dd)") LocalDate startDate,
            @McpToolParam(description = "End date (yyyy-MM-dd)") LocalDate endDate) {
        return support.call(() -> releases.create(projectId, support.validated(new ReleaseRequest(name, vision, startDate, endDate))));
    }

    @McpTool(name = "get_release", description = "Get one release of a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.call(() -> releases.get(projectId, releaseId));
    }

    @McpTool(name = "update_release", description = "Partially update a release: only the given fields change. An empty vision clears it. Dates must not overlap another release and must contain its sprints; they cannot change once the release is done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId,
            @McpToolParam(description = "Release name, up to 100 characters; omit to keep", required = false) String name,
            @McpToolParam(description = "Vision; omit to keep, empty string to clear", required = false) String vision,
            @McpToolParam(description = "Start date (yyyy-MM-dd); omit to keep", required = false) LocalDate startDate,
            @McpToolParam(description = "End date (yyyy-MM-dd); omit to keep", required = false) LocalDate endDate) {
        return support.call(() -> {
            ReleaseDto current = releases.get(projectId, releaseId);
            return releases.update(projectId, releaseId, support.validated(new ReleaseRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(vision, current.vision()),
                    ToolSupport.keep(startDate, current.startDate()), ToolSupport.keep(endDate, current.endDate()))));
        });
    }

    @McpTool(name = "delete_release", description = "Destructive: delete a waiting release and its sprints; their stories go back to the backlog.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.run(() -> releases.delete(projectId, releaseId));
    }

    @McpTool(name = "activate_release", description = "Start a release (only one release can be in progress).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object activateRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.call(() -> releases.activate(projectId, releaseId));
    }

    @McpTool(name = "close_release", description = "Close a release once all of its sprints are done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object closeRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.call(() -> releases.close(projectId, releaseId));
    }

    @McpTool(name = "reopen_release", description = "Reopen a done release; the next release must still be waiting and no other release in progress.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object reopenRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.call(() -> releases.reopen(projectId, releaseId));
    }

    @McpTool(name = "list_sprints", description = "List the sprints of a release, or of the whole project when no release is given, optionally by state.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listSprints(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Only sprints of this release", required = false) Long releaseId,
            @McpToolParam(description = "Only sprints in this state (project-wide listing only)", required = false) TimeboxState state) {
        return support.call(() -> releaseId != null ? sprints.listByRelease(projectId, releaseId) : sprints.listByProject(projectId, state));
    }

    @McpTool(name = "create_sprint", description = "Create a sprint in a release; dates must fit in the release and not overlap another sprint.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId,
            @McpToolParam(description = "Sprint goal", required = false) String goal,
            @McpToolParam(description = "Start date (yyyy-MM-dd)") LocalDate startDate,
            @McpToolParam(description = "End date (yyyy-MM-dd)") LocalDate endDate,
            @McpToolParam(description = "Delivered version", required = false) String deliveredVersion,
            @McpToolParam(description = "Retrospective", required = false) String retrospective,
            @McpToolParam(description = "Definition of done", required = false) String doneDefinition) {
        return support.call(() -> sprints.create(projectId, releaseId, support.validated(new SprintRequest(goal, startDate, endDate, deliveredVersion, retrospective, doneDefinition))));
    }

    @McpTool(name = "get_sprint", description = "Get one sprint of a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> sprints.get(projectId, sprintId));
    }

    @McpTool(name = "generate_sprints", description = "Fill the remaining time of an open release with consecutive sprints of the given duration. Returns the sprints created.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object generateSprints(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId,
            @McpToolParam(description = "Duration of each sprint in days, 1 to 60, default 14", required = false) Integer durationDays) {
        return support.call(() -> sprints.generate(projectId, releaseId, support.validated(new SprintGenerateRequest(durationDays))));
    }

    @McpTool(name = "update_sprint", description = "Partially update a sprint: only the given fields change. An empty string clears a text field. Dates must fit in the release and not overlap another sprint; changing the start date of a sprint in progress, or any date of a done sprint, fails with SPRINT_DATES_LOCKED (re-sending the current value is accepted).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId,
            @McpToolParam(description = "Sprint goal; omit to keep, empty string to clear", required = false) String goal,
            @McpToolParam(description = "Start date (yyyy-MM-dd); omit to keep", required = false) LocalDate startDate,
            @McpToolParam(description = "End date (yyyy-MM-dd); omit to keep", required = false) LocalDate endDate,
            @McpToolParam(description = "Delivered version; omit to keep, empty string to clear", required = false) String deliveredVersion,
            @McpToolParam(description = "Retrospective; omit to keep, empty string to clear", required = false) String retrospective,
            @McpToolParam(description = "Definition of done; omit to keep, empty string to clear", required = false) String doneDefinition) {
        return support.call(() -> {
            SprintDto current = sprints.get(projectId, sprintId);
            return sprints.update(projectId, sprintId, support.validated(new SprintRequest(
                    ToolSupport.text(goal, current.goal()), ToolSupport.keep(startDate, current.startDate()),
                    ToolSupport.keep(endDate, current.endDate()),
                    ToolSupport.text(deliveredVersion, current.deliveredVersion()),
                    ToolSupport.text(retrospective, current.retrospective()),
                    ToolSupport.text(doneDefinition, current.doneDefinition()))));
        });
    }

    @McpTool(name = "delete_sprint", description = "Destructive: delete a waiting sprint; its stories go back to the backlog and its urgent and recurrent tasks are deleted.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.run(() -> sprints.delete(projectId, sprintId));
    }

    @McpTool(name = "activate_sprint", description = "Start a sprint (only one sprint can be in progress).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object activateSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> sprints.activate(projectId, sprintId));
    }

    @McpTool(name = "close_sprint", description = "Close a sprint; stories that are not done return to the backlog.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object closeSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> sprints.close(projectId, sprintId));
    }

    @McpTool(name = "reopen_sprint", description = "Reopen a done sprint of the release in progress; the next sprint must still be waiting and no other sprint in progress.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object reopenSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> sprints.reopen(projectId, sprintId));
    }

    @McpTool(name = "plan_story", description = "Plan an estimated story in a sprint.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object planStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId,
            @McpToolParam(description = "Position in the sprint, at least 1", required = false) Integer rank) {
        return support.call(() -> planning.plan(projectId, storyId, support.validated(new PlanRequest(sprintId, rank))));
    }

    @McpTool(name = "unplan_story", description = "Remove a story from its sprint and put it back in the backlog.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object unplanStory(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> planning.unplan(projectId, storyId));
    }

    @McpTool(name = "autoplan_sprint", description = "Fill a waiting sprint with the top-ranked estimated backlog stories, in rank order, until their total effort would exceed the planned velocity. Returns the stories planned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object autoPlanSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId,
            @McpToolParam(description = "Planned velocity: maximum total effort of the sprint, 0 or more; omit to use the team velocity (average of the team's last 3 closed sprints), required before the first closed sprint", required = false) BigDecimal plannedVelocity) {
        return support.call(() -> planning.autoPlan(projectId, sprintId, support.validated(new AutoPlanRequest(plannedVelocity))));
    }

    @McpTool(name = "unplan_sprint_stories", description = "Put every unfinished story of a sprint back at the top of the backlog. Returns the stories unplanned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object unplanSprintStories(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> planning.unplanAll(projectId, sprintId));
    }

    @McpTool(name = "autoplan_release", description = "Fill the waiting sprints of a release, in order, with the top-ranked estimated backlog stories: each sprint takes stories in rank order until their total effort would exceed the planned velocity, then the next sprint goes on. The sprint in progress is not touched. Returns the stories planned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object autoPlanRelease(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId,
            @McpToolParam(description = "Planned velocity: maximum total effort of each sprint, 0 or more; omit to use the team velocity (average of the team's last 3 closed sprints), required before the first closed sprint", required = false) BigDecimal plannedVelocity) {
        return support.call(() -> planning.autoPlanRelease(projectId, releaseId, support.validated(new AutoPlanRequest(plannedVelocity))));
    }

    @McpTool(name = "unplan_release_stories", description = "Put every unfinished story of the waiting sprints of a release back at the top of the backlog, in release order. The sprint in progress keeps its stories. Returns the stories unplanned.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object unplanReleaseStories(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.call(() -> planning.unplanRelease(projectId, releaseId));
    }

    @McpTool(name = "shift_story_to_next_sprint", description = "Move a planned or in-progress story to the top of the next sprint.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object shiftStoryToNextSprint(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> planning.shiftToNext(projectId, storyId));
    }

    @McpTool(name = "mark_story_done", description = "Mark an in-progress story as done.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object markStoryDone(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> planning.done(projectId, storyId));
    }

    @McpTool(name = "mark_story_undone", description = "Reopen a done story of a sprint that is still in progress.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object markStoryUndone(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId) {
        return support.call(() -> planning.undone(projectId, storyId));
    }
}
