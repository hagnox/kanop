// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.PortfolioAlignmentDto;
import org.tbounsiar.kanop.api.dto.PortfolioAlignmentDto.Status;
import org.tbounsiar.kanop.api.dto.PortfolioProgressDto;
import org.tbounsiar.kanop.api.dto.PortfolioProjectDto;
import org.tbounsiar.kanop.api.dto.PortfolioProjectProgressDto;
import org.tbounsiar.kanop.api.dto.PortfolioSprintPointsDto;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

// Portfolio members see these summaries of every project of the portfolio, as a portfolio stakeholder reads its
// projects in the legacy application.
@Service
@RequiredArgsConstructor
public class PortfolioReportService {

    private final ProjectRepository projectRepository;
    private final ReleaseRepository releaseRepository;
    private final SprintRepository sprintRepository;
    private final StoryRepository storyRepository;
    private final Clock clock;

    /**
     * Legacy PortfolioController.synchronizedProjects: each project's dates are the start (not before today) and the
     * end of every release and sprint still to end. The lists are cut to the shortest one and projects with equal
     * lists form a group; outside the largest group (the first one on a tie) a project is out of step.
     */
    @PreAuthorize("@portfolioSecurity.visible(#id)")
    @Transactional(readOnly = true)
    public PortfolioAlignmentDto alignment(Long id) {
        LocalDate today = LocalDate.now(clock);
        List<Project> projects = projectRepository.findByPortfolioIdIn(List.of(id));
        List<Long> projectIds = projects.stream().map(Project::getId).toList();
        Map<Long, List<LocalDate>> dates = new LinkedHashMap<>();
        projects.forEach(project -> dates.put(project.getId(), new ArrayList<>()));
        if (!projectIds.isEmpty()) {
            for (Release release : releaseRepository.findEndingAfter(projectIds, today)) {
                addSpan(dates.get(release.getProject().getId()), release.getStartDate(), release.getEndDate(), today);
            }
            for (Sprint sprint : sprintRepository.findByProjects(projectIds)) {
                if (sprint.getEndDate().isAfter(today)) {
                    addSpan(dates.get(sprint.getProjectId()), sprint.getStartDate(), sprint.getEndDate(), today);
                }
            }
        }
        dates.values().removeIf(List::isEmpty);
        if (dates.size() < 2) {
            return new PortfolioAlignmentDto(Status.NOT_ENOUGH_DATES, null, List.of());
        }
        dates.values().forEach(list -> list.sort(Comparator.naturalOrder()));
        int shortest = dates.values().stream().mapToInt(List::size).min().orElseThrow();
        Map<List<LocalDate>, List<Long>> groups = dates.entrySet().stream().collect(Collectors.groupingBy(
                entry -> entry.getValue().subList(0, shortest), LinkedHashMap::new,
                Collectors.mapping(Map.Entry::getKey, Collectors.toList())));
        if (groups.size() == 1) {
            List<LocalDate> shared = groups.keySet().iterator().next();
            return new PortfolioAlignmentDto(Status.ALIGNED, shared.getLast(), List.of());
        }
        List<Long> largest = groups.values().stream().max(Comparator.comparingInt(List::size)).orElseThrow();
        List<PortfolioProjectDto> misaligned = projects.stream()
                .filter(project -> dates.containsKey(project.getId()) && !largest.contains(project.getId()))
                .map(PortfolioProjectDto::of)
                .toList();
        return new PortfolioAlignmentDto(Status.MISALIGNED, null, misaligned);
    }

    /** Points done per sprint of each project: closed sprints and the current one, by start date. */
    @PreAuthorize("@portfolioSecurity.visible(#id)")
    @Transactional(readOnly = true)
    public PortfolioProgressDto progress(Long id) {
        List<Project> projects = projectRepository.findByPortfolioIdIn(List.of(id));
        Map<Long, List<Sprint>> sprints = projects.isEmpty() ? Map.of()
                : sprintRepository.findByProjects(projects.stream().map(Project::getId).toList()).stream()
                        .filter(sprint -> sprint.getState() != TimeboxState.WAIT)
                        .sorted(Comparator.comparing(Sprint::getStartDate).thenComparing(Sprint::getId))
                        .collect(Collectors.groupingBy(Sprint::getProjectId));
        return new PortfolioProgressDto(projects.stream()
                .map(project -> new PortfolioProjectProgressDto(project.getId(), project.getPkey(), project.getName(),
                        sprints.getOrDefault(project.getId(), List.of()).stream().map(this::points).toList()))
                .toList());
    }

    private PortfolioSprintPointsDto points(Sprint sprint) {
        var done = sprint.getState() == TimeboxState.DONE ? sprint.getVelocity()
                : storyRepository.findSprintTotals(sprint.getId()).donePoints();
        return new PortfolioSprintPointsDto(sprint.getId(), sprint.getNumber(), sprint.getRelease().getName(),
                sprint.getState(), sprint.getStartDate(), sprint.getEndDate(), SprintSnapshotService.orZero(done));
    }

    private static void addSpan(List<LocalDate> dates, LocalDate start, LocalDate end, LocalDate today) {
        dates.add(start.isBefore(today) ? today : start);
        dates.add(end);
    }
}
