// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.KanbanMetricsDto;
import org.tbounsiar.kanop.api.dto.CumulativeFlowDto;
import org.tbounsiar.kanop.api.dto.ParkingLotDto;
import org.tbounsiar.kanop.api.dto.ProjectVelocityDto;
import org.tbounsiar.kanop.api.dto.ReleaseReportDto;
import org.tbounsiar.kanop.api.dto.SprintReportDto;
import org.tbounsiar.kanop.api.service.KanbanMetricsService;
import org.tbounsiar.kanop.api.service.ReportService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;
    private final KanbanMetricsService kanbanMetricsService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/sprints/{id}/report")
    public SprintReportDto sprintReport(@PathVariable Long projectId, @PathVariable Long id) {
        return reportService.sprintReport(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/releases/{id}/report")
    public ReleaseReportDto releaseReport(@PathVariable Long projectId, @PathVariable Long id) {
        return reportService.releaseReport(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/releases/{id}/parking-lot")
    public ParkingLotDto releaseParkingLot(@PathVariable Long projectId, @PathVariable Long id) {
        return reportService.parkingLot(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/parking-lot")
    public ParkingLotDto parkingLot(@PathVariable Long projectId) {
        return reportService.parkingLot(projectId, null);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/releases/{id}/cumulative-flow")
    public CumulativeFlowDto releaseCumulativeFlow(@PathVariable Long projectId, @PathVariable Long id) {
        return reportService.cumulativeFlow(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/cumulative-flow")
    public CumulativeFlowDto cumulativeFlow(@PathVariable Long projectId) {
        return reportService.cumulativeFlow(projectId, null);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/velocity")
    public ProjectVelocityDto velocity(@PathVariable Long projectId) {
        return reportService.projectVelocity(projectId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/kanban/metrics")
    public KanbanMetricsDto kanbanMetrics(@PathVariable Long projectId,
                                          @RequestParam(required = false) LocalDate from,
                                          @RequestParam(required = false) LocalDate to) {
        return kanbanMetricsService.metrics(projectId, from, to);
    }
}
