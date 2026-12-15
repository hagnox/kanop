// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CumulativeFlowDto;
import org.tbounsiar.kanop.api.dto.CumulativeFlowPointDto;
import org.tbounsiar.kanop.api.dto.ParkingLotDto;
import org.tbounsiar.kanop.api.dto.ParkingLotFeatureDto;
import org.tbounsiar.kanop.api.dto.ProjectVelocityDto;
import org.tbounsiar.kanop.api.dto.ProjectVelocitySprintDto;
import org.tbounsiar.kanop.api.dto.ReleaseReportDto;
import org.tbounsiar.kanop.api.dto.ReleaseReportSprintDto;
import org.tbounsiar.kanop.api.dto.SprintReportDayDto;
import org.tbounsiar.kanop.api.dto.SprintReportDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.SprintFlow;
import org.tbounsiar.kanop.api.model.SprintSnapshot;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.FeatureStoryCount;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.SprintSnapshotRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final ProjectTypeGuard projectType;
    private final SprintSnapshotRepository snapshotRepository;
    private final SprintRepository sprintRepository;
    private final ReleaseRepository releaseRepository;
    private final StoryRepository storyRepository;
    private final FeatureRepository featureRepository;
    private final SprintSnapshotService snapshots;
    private final SprintFlowService sprintFlows;
    private final Clock clock;
    private final PlanningSupport planning;
    private final ProjectPreferencesService preferences;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public SprintReportDto sprintReport(Long projectId, Long sprintId) {
        projectType.requireScrum(projectId);
        Sprint sprint = planning.findSprint(projectId, sprintId);
        List<SprintSnapshot> rows = sprint.getState() == TimeboxState.WAIT
                ? List.of() : snapshotRepository.findBySprintIdOrderBySnapshotDate(sprint.getId());
        LocalDate start = sprint.getStartDate();
        LocalDate end = sprint.getEndDate();
        LocalDate last = end;
        LocalDate dataLimit = null;
        if (!rows.isEmpty()) {
            LocalDate lastRow = rows.getLast().getSnapshotDate();
            last = max(last, lastRow);
            dataLimit = sprint.getState() == TimeboxState.IN_PROGRESS ? preferences.today(projectId) : lastRow;
        }
        if (sprint.getState() == TimeboxState.DONE && sprint.getDoneAt() != null) {
            last = max(last, LocalDate.ofInstant(sprint.getDoneAt(), preferences.zone(projectId)));
        }
        BigDecimal baseline = sprint.getInitialRemainingTime();
        long span = ChronoUnit.DAYS.between(start, end);
        List<SprintReportDayDto> days = new ArrayList<>();
        int next = 0;
        SprintSnapshot current = null;
        long index = 0;
        for (LocalDate day = start; !day.isAfter(last); day = day.plusDays(1), index++) {
            while (next < rows.size() && !rows.get(next).getSnapshotDate().isAfter(day)) {
                current = rows.get(next++);
            }
            BigDecimal ideal = ideal(baseline, index, span, day.isAfter(end));
            SprintSnapshot row = dataLimit == null || day.isAfter(dataLimit) ? null : current;
            days.add(row == null
                    ? new SprintReportDayDto(day, null, ideal, null, null, null, null, null, null, null)
                    : new SprintReportDayDto(day, row.getRemainingHours(), ideal, row.getSpentHours(),
                            row.getTaskCount(), row.getDoneTaskCount(), row.getStoryCount(),
                            row.getDoneStoryCount(), row.getTotalPoints(), row.getDonePoints()));
        }
        return new SprintReportDto(sprint.getId(), sprint.getState(), start, end, baseline, days);
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ReleaseReportDto releaseReport(Long projectId, Long releaseId) {
        projectType.requireScrum(projectId);
        Release release = findRelease(projectId, releaseId);
        List<Sprint> sprints = sprintRepository.findByReleaseIdOrderByOrderNumber(release.getId());
        List<Long> doneIds = sprints.stream().filter(sprint -> sprint.getState() == TimeboxState.DONE)
                .map(Sprint::getId).toList();
        Map<Long, SprintSnapshot> latest = doneIds.isEmpty() ? Map.of()
                : PlanningSupport.index(snapshotRepository.findLatestBySprintIds(doneIds),
                        snapshot -> snapshot.getSprint().getId());
        List<ReleaseReportSprintDto> result = new ArrayList<>();
        BigDecimal cumulative = BigDecimal.ZERO;
        for (Sprint sprint : sprints) {
            BigDecimal capacity = null;
            BigDecimal velocity = null;
            BigDecimal scope = null;
            switch (sprint.getState()) {
                case DONE -> {
                    capacity = sprint.getCapacity();
                    velocity = SprintSnapshotService.orZero(sprint.getVelocity());
                    SprintSnapshot snapshot = latest.get(sprint.getId());
                    scope = snapshot == null ? null : snapshot.getReleaseScopePoints();
                }
                case IN_PROGRESS -> {
                    capacity = sprint.getCapacity();
                    velocity = SprintSnapshotService.orZero(
                            storyRepository.findSprintTotals(sprint.getId()).donePoints());
                    scope = snapshots.releaseScope(release.getId());
                }
                case WAIT -> cumulative = null;
            }
            if (cumulative != null) {
                cumulative = cumulative.add(velocity);
            }
            result.add(new ReleaseReportSprintDto(sprint.getId(), sprint.getOrderNumber(), sprint.getNumber(),
                    sprint.getGoal(), sprint.getState(), sprint.getStartDate(), sprint.getEndDate(), capacity, velocity,
                    scope, cumulative));
        }
        return new ReleaseReportDto(release.getId(), release.getState(), result);
    }

    /**
     * Legacy parking lot: each feature's share of done stories, by count. At project level every story of the
     * feature counts, at release level only those planned in a sprint of the release. A feature without such a
     * story is left out. Least complete first, then by name.
     */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ParkingLotDto parkingLot(Long projectId, Long releaseId) {
        projectType.requireScrum(projectId);
        List<FeatureStoryCount> counts = releaseId == null
                ? storyRepository.countByFeature(projectId)
                : storyRepository.countByFeatureInRelease(findRelease(projectId, releaseId).getId());
        Map<Long, FeatureStoryCount> byFeature = PlanningSupport.index(counts, FeatureStoryCount::featureId);
        List<ParkingLotFeatureDto> features = featureRepository.findByProjectIdOrderByRank(projectId).stream()
                .filter(feature -> byFeature.containsKey(feature.getId()))
                .map(feature -> {
                    FeatureStoryCount count = byFeature.get(feature.getId());
                    BigDecimal percent = BigDecimal.valueOf(count.doneCount() * 100)
                            .divide(BigDecimal.valueOf(count.count()), 1, RoundingMode.HALF_UP);
                    return new ParkingLotFeatureDto(feature.getId(), feature.getUid(), feature.getName(),
                            feature.getColor(), count.count(), count.doneCount(), percent);
                })
                .sorted(Comparator.comparing(ParkingLotFeatureDto::percent)
                        .thenComparing(ParkingLotFeatureDto::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
        return new ParkingLotDto(releaseId, features);
    }

    /** Legacy project velocity vs capacity: one point per closed sprint, every release in order. */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ProjectVelocityDto projectVelocity(Long projectId) {
        projectType.requireScrum(projectId);
        List<ProjectVelocitySprintDto> sprints = sprintRepository.findByProject(projectId).stream()
                .filter(sprint -> sprint.getState() == TimeboxState.DONE)
                .map(sprint -> new ProjectVelocitySprintDto(sprint.getId(), sprint.getNumber(),
                        sprint.getRelease().getId(), sprint.getRelease().getName(), sprint.getGoal(),
                        sprint.getStartDate(), sprint.getEndDate(), sprint.getCapacity(),
                        SprintSnapshotService.orZero(sprint.getVelocity())))
                .toList();
        return new ProjectVelocityDto(sprints);
    }

    /**
     * Legacy cumulative flow: the project's stories per state when each release started, at every sprint close and
     * now for the sprint in progress, release after release. At release level only that release's points. Sprints
     * closed before these counts were kept have no point.
     */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public CumulativeFlowDto cumulativeFlow(Long projectId, Long releaseId) {
        projectType.requireScrum(projectId);
        Long scope = releaseId == null ? null : findRelease(projectId, releaseId).getId();
        Map<Long, Map<SprintFlow.Kind, SprintFlow>> flows = sprintFlows.bySprint(projectId);
        Map<Long, List<Sprint>> releases = new LinkedHashMap<>();
        for (Sprint sprint : sprintRepository.findByProject(projectId)) {
            if (scope == null || scope.equals(sprint.getRelease().getId())) {
                releases.computeIfAbsent(sprint.getRelease().getId(), id -> new ArrayList<>()).add(sprint);
            }
        }
        List<CumulativeFlowPointDto> points = new ArrayList<>();
        releases.values().forEach(sprints -> {
            Release release = sprints.getFirst().getRelease();
            sprints.stream()
                    .map(sprint -> flows.getOrDefault(sprint.getId(), Map.of()).get(SprintFlow.Kind.ACTIVATION))
                    .filter(Objects::nonNull)
                    .min(Comparator.comparing(SprintFlow::getTakenAt))
                    .ifPresent(start -> points.add(flowPoint(CumulativeFlowPointDto.Kind.START, start)));
            for (Sprint sprint : sprints) {
                SprintFlow close = flows.getOrDefault(sprint.getId(), Map.of()).get(SprintFlow.Kind.CLOSE);
                if (sprint.getState() == TimeboxState.DONE && close != null) {
                    points.add(flowPoint(CumulativeFlowPointDto.Kind.CLOSE, close));
                } else if (sprint.getState() == TimeboxState.IN_PROGRESS) {
                    Map<StoryState, Long> now = sprintFlows.counts(projectId);
                    points.add(new CumulativeFlowPointDto(CumulativeFlowPointDto.Kind.LIVE, sprint.getId(),
                            sprint.getNumber(), release.getId(), release.getName(), Instant.now(clock),
                            now.get(StoryState.SUGGESTED), now.get(StoryState.ACCEPTED),
                            now.get(StoryState.ESTIMATED), now.get(StoryState.PLANNED),
                            now.get(StoryState.IN_PROGRESS), now.get(StoryState.DONE)));
                }
            }
        });
        return new CumulativeFlowDto(scope, points);
    }

    private static CumulativeFlowPointDto flowPoint(CumulativeFlowPointDto.Kind kind, SprintFlow flow) {
        Sprint sprint = flow.getSprint();
        Release release = sprint.getRelease();
        return new CumulativeFlowPointDto(kind, sprint.getId(), sprint.getNumber(), release.getId(),
                release.getName(), flow.getTakenAt(), flow.getSuggested(), flow.getAccepted(), flow.getEstimated(),
                flow.getPlanned(), flow.getInProgress(), flow.getDone());
    }

    private Release findRelease(Long projectId, Long releaseId) {
        return releaseRepository.findByIdAndProjectId(releaseId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RELEASE_NOT_FOUND));
    }

    private static BigDecimal ideal(BigDecimal baseline, long index, long span, boolean afterEnd) {
        if (baseline == null || baseline.signum() <= 0 || afterEnd) {
            return null;
        }
        if (span == 0) {
            return BigDecimal.ZERO.setScale(2);
        }
        return baseline.multiply(BigDecimal.valueOf(span - index))
                .divide(BigDecimal.valueOf(span), 2, RoundingMode.HALF_UP);
    }

    private static LocalDate max(LocalDate first, LocalDate second) {
        return second.isAfter(first) ? second : first;
    }
}
