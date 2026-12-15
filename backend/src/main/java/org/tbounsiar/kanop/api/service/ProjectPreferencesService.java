// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ProjectPreferencesDto;
import org.tbounsiar.kanop.api.dto.ProjectPreferencesRequest;
import org.tbounsiar.kanop.api.exception.ValidationException;
import org.tbounsiar.kanop.api.model.ProjectPreferences;
import org.tbounsiar.kanop.api.repository.ProjectPreferencesRepository;

/**
 * Preferences of a project (legacy ProjectPreferences): read by its members, changed by the Product Owner and the
 * Scrum Master. The task, story and sprint services read them through {@link #current} to apply their rules.
 */
@Service
@RequiredArgsConstructor
public class ProjectPreferencesService {

    private final ProjectPreferencesRepository repository;
    private final PlanningSupport planning;
    private final Clock clock;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public ProjectPreferencesDto get(Long projectId) {
        return toDto(current(projectId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ProjectPreferencesDto update(Long projectId, ProjectPreferencesRequest request) {
        planning.lockProject(projectId);
        ProjectPreferences preferences = repository.findByProjectId(projectId).orElseGet(() -> {
            ProjectPreferences created = new ProjectPreferences();
            created.setProjectId(projectId);
            return created;
        });
        if (request.timeZone() != null) {
            preferences.setTimeZone(validZone(request.timeZone().strip()));
        }
        if (request.noEstimation() != null) {
            preferences.setNoEstimation(request.noEstimation());
        }
        if (request.autoDoneStory() != null) {
            preferences.setAutoDoneStory(request.autoDoneStory());
        }
        if (request.assignOnCreateTask() != null) {
            preferences.setAssignOnCreateTask(request.assignOnCreateTask());
        }
        if (request.assignOnBeginTask() != null) {
            preferences.setAssignOnBeginTask(request.assignOnBeginTask());
        }
        if (request.urgentTaskLimit() != null) {
            preferences.setUrgentTaskLimit(request.urgentTaskLimit());
        }
        if (request.sprintDurationDays() != null) {
            preferences.setSprintDurationDays(request.sprintDurationDays());
        }
        if (request.displayUrgentTasks() != null) {
            preferences.setDisplayUrgentTasks(request.displayUrgentTasks());
        }
        if (request.displayRecurrentTasks() != null) {
            preferences.setDisplayRecurrentTasks(request.displayRecurrentTasks());
        }
        repository.save(preferences);
        return toDto(preferences);
    }

    /** The project's preferences, or the defaults when it has none; package-private: no caller check. */
    @Transactional(readOnly = true)
    ProjectPreferences current(Long projectId) {
        return repository.findByProjectId(projectId).orElseGet(ProjectPreferences::new);
    }

    /** Zone of the project's reports and snapshots: its own, else the server's reports zone. */
    @Transactional(readOnly = true)
    ZoneId zone(Long projectId) {
        return zoneOf(current(projectId));
    }

    @Transactional(readOnly = true)
    LocalDate today(Long projectId) {
        return LocalDate.now(clock.withZone(zone(projectId)));
    }

    private ZoneId zoneOf(ProjectPreferences preferences) {
        return preferences.getTimeZone() == null ? clock.getZone() : ZoneId.of(preferences.getTimeZone());
    }

    private static String validZone(String zone) {
        if (zone.isEmpty()) {
            return null;
        }
        try {
            return ZoneId.of(zone).getId();
        } catch (DateTimeException exception) {
            throw new ValidationException(Map.of("timeZone", "unknown time zone"));
        }
    }

    private ProjectPreferencesDto toDto(ProjectPreferences preferences) {
        return new ProjectPreferencesDto(preferences.isNoEstimation(), preferences.isAutoDoneStory(),
                preferences.isAssignOnCreateTask(), preferences.isAssignOnBeginTask(),
                preferences.getUrgentTaskLimit(), preferences.getSprintDurationDays(), preferences.getTimeZone(),
                zoneOf(preferences).getId(), preferences.isDisplayUrgentTasks(), preferences.isDisplayRecurrentTasks());
    }
}
