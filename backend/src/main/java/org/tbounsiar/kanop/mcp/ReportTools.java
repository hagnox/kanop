// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.KanbanMetricsService;
import org.tbounsiar.kanop.api.service.ReportService;

@Component
@RequiredArgsConstructor
public class ReportTools {

    private final ToolSupport support;
    private final ReportService reports;
    private final KanbanMetricsService kanbanMetrics;

    @McpTool(name = "get_sprint_report", description = "Get the daily burndown and burnup of a sprint: remaining "
            + "and spent hours, ideal line, task, story and point counts per calendar day (null on days without data).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getSprintReport(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId) {
        return support.call(() -> reports.sprintReport(projectId, sprintId));
    }

    @McpTool(name = "get_release_report", description = "Get the burnup and velocity of a release: per sprint the "
            + "capacity, velocity, release scope points and cumulative done points.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getReleaseReport(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId) {
        return support.call(() -> reports.releaseReport(projectId, releaseId));
    }

    @McpTool(name = "get_parking_lot", description = "Get the parking lot of a Scrum project or of one of its "
            + "releases: per feature, its stories, its done stories and the percentage done (by count). At project "
            + "level every story of the feature counts, for a release only those planned in its sprints. Features "
            + "without such a story are left out; least complete first.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getParkingLot(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of a release; omit for the whole project", required = false)
            Long releaseId) {
        return support.call(() -> reports.parkingLot(projectId, releaseId));
    }

    @McpTool(name = "get_project_velocity", description = "Get the velocity of a Scrum project: per closed sprint, "
            + "every release in order, its capacity (points planned at activation) and its velocity (points done).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getProjectVelocity(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> reports.projectVelocity(projectId));
    }

    @McpTool(name = "get_cumulative_flow", description = "Get the cumulative flow of a Scrum project or of one of "
            + "its releases: the number of stories of the whole project in each state (suggested, accepted, "
            + "estimated, planned, in progress, done) when each release started (START), at every sprint close "
            + "(CLOSE) and now for the sprint in progress (LIVE). Sprints closed before the counts were kept have no "
            + "point.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getCumulativeFlow(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of a release; omit for the whole project", required = false)
            Long releaseId) {
        return support.call(() -> reports.cumulativeFlow(projectId, releaseId));
    }

    @McpTool(name = "get_kanban_metrics", description = "Get the throughput and cycle time of a Kanban project "
            + "from its story state history: stories finished per week (Monday to Sunday), cycle time in days from "
            + "the first time in progress to done (median and 85th percentile, per week and over the range) and the "
            + "finished stories. Days and weeks follow the server's report time zone. Default range: the last 12 weeks "
            + "up to today; at most a year.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getKanbanMetrics(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "First day of the range (yyyy-MM-dd); omit for the 12 weeks ending with the week of the last day",
                    required = false) LocalDate from,
            @McpToolParam(description = "Last day of the range (yyyy-MM-dd); omit for today", required = false)
            LocalDate to) {
        return support.call(() -> kanbanMetrics.metrics(projectId, from, to));
    }
}
