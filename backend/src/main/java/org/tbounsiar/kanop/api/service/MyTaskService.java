// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.DailyTasksDto;
import org.tbounsiar.kanop.api.dto.MyProjectTasksDto;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/** The tasks the current user holds: across projects ("My tasks") and for the daily meeting of a project. */
@Service
@RequiredArgsConstructor
public class MyTaskService {

    static final int MAX_DAYS = 30;

    private final TaskRepository taskRepository;
    private final SprintRepository sprintRepository;
    private final TaskAssembler taskAssembler;
    private final ProjectTypeGuard projectType;
    private final ProjectSecurity security;

    /**
     * The to-do and in-progress tasks of the current user in the sprints not done yet (any task of a Kanban
     * project), grouped by project by name, in-progress tasks first. A project the user no longer sees is left out.
     */
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<MyProjectTasksDto> listMine() {
        Comparator<Task> order = Comparator.comparing((Task task) -> task.getState() != TaskState.IN_PROGRESS)
                .thenComparing(task -> task.getSprint() == null ? 0 : task.getSprint().getId())
                .thenComparingInt(Task::getRank)
                .thenComparing(Task::getId);
        Map<Project, List<Task>> byProject = new LinkedHashMap<>();
        taskRepository.findOpenOnBoardByResponsible(CurrentUser.id()).stream()
                .filter(task -> security.canRead(task.getProject().getId()))
                .sorted(Comparator.comparing((Task task) -> task.getProject().getName(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(task -> task.getProject().getId())
                        .thenComparing(order))
                .forEach(task -> byProject.computeIfAbsent(task.getProject(), project -> new ArrayList<>())
                        .add(task));
        return byProject.entrySet().stream()
                .map(entry -> MyProjectTasksDto.of(entry.getKey(), taskAssembler.toDtos(entry.getValue())))
                .toList();
    }

    /** Legacy daily view: the current user's tasks of the sprint in progress, done ones of the last days only. */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public DailyTasksDto daily(Long projectId, int days) {
        if (days < 1 || days > MAX_DAYS) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "days must be between 1 and " + MAX_DAYS);
        }
        projectType.requireScrum(projectId);
        Sprint sprint = sprintRepository.findByProject(projectId).stream()
                .filter(candidate -> candidate.getState() == TimeboxState.IN_PROGRESS)
                .findFirst()
                .orElse(null);
        if (sprint == null) {
            return new DailyTasksDto(null, days, List.of(), List.of(), List.of(), List.of());
        }
        Instant since = Instant.now().minus(Duration.ofDays(days));
        List<Task> mine = taskRepository.findDetailedBySprintAndResponsible(sprint.getId(), CurrentUser.id()).stream()
                .sorted(Comparator.comparingInt(Task::getRank).thenComparing(Task::getId))
                .toList();
        return new DailyTasksDto(sprint.getId(), days,
                pick(mine, task -> task.getState() == TaskState.IN_PROGRESS && !task.isBlocked()),
                pick(mine, task -> task.getState() != TaskState.DONE && task.isBlocked()),
                pick(mine, task -> task.getState() == TaskState.DONE && task.getDoneAt() != null
                        && !task.getDoneAt().isBefore(since)),
                pick(mine, task -> task.getState() == TaskState.TODO && !task.isBlocked()));
    }

    private List<TaskDto> pick(List<Task> tasks, Predicate<Task> filter) {
        return taskAssembler.toDtos(tasks.stream().filter(filter).toList());
    }
}
