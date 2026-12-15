// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.SprintDto;
import org.tbounsiar.kanop.api.dto.SprintGenerateRequest;
import org.tbounsiar.kanop.api.dto.SprintRequest;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.TimeboxChangedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.SprintFlow;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

@Service
@RequiredArgsConstructor
public class SprintService {

    private final ProjectTypeGuard projectType;
    private final DomainEvents events;
    private final SprintAssembler assembler;
    private final SprintRepository sprintRepository;
    private final ReleaseRepository releaseRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final RankingService rankingService;
    private final ReleaseService releaseService;
    private final PlanningSupport planning;
    private final SprintSnapshotService snapshots;
    private final SprintFlowService flows;
    private final StoryTransitions transitions;
    private final Clock clock;
    private final ProjectPreferencesService preferences;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<SprintDto> listByRelease(Long projectId, Long releaseId) {
        projectType.requireScrum(projectId);
        findRelease(projectId, releaseId);
        return assembler.toDtos(sprintRepository.findByReleaseIdOrderByOrderNumber(releaseId));
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<SprintDto> listByProject(Long projectId, TimeboxState state) {
        projectType.requireScrum(projectId);
        return assembler.toDtos(sprintRepository.findByProject(projectId).stream()
                .filter(sprint -> state == null || sprint.getState() == state).toList());
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public SprintDto get(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        return assembler.toDtos(List.of(planning.findSprint(projectId, id))).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public SprintDto create(Long projectId, Long releaseId, SprintRequest request) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Release release = findRelease(projectId, releaseId);
        requireReleaseOpen(release);
        List<Sprint> sprints = sprintRepository.findByReleaseIdOrderByOrderNumber(releaseId);
        validateDates(release, request.startDate(), request.endDate());
        if (!sprints.isEmpty() && !request.startDate().isAfter(sprints.getLast().getEndDate())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_OVERLAP);
        }
        Sprint sprint = newSprint(release, sprints.size() + 1, planning.reserveSprintNumbers(projectId, 1),
                request.startDate(), request.endDate());
        sprint.setGoal(request.goal());
        sprint.setDeliveredVersion(request.deliveredVersion());
        sprint.setRetrospective(request.retrospective());
        sprint.setDoneDefinition(request.doneDefinition());
        sprintRepository.save(sprint);
        return assembler.toDtos(List.of(sprint)).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public List<SprintDto> generate(Long projectId, Long releaseId, SprintGenerateRequest request) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Release release = findRelease(projectId, releaseId);
        requireReleaseOpen(release);
        int duration = request == null || request.durationDays() == null
                ? preferences.current(projectId).getSprintDurationDays() : request.durationDays();
        List<Sprint> sprints = sprintRepository.findByReleaseIdOrderByOrderNumber(releaseId);
        LocalDate start = sprints.isEmpty() ? release.getStartDate() : sprints.getLast().getEndDate().plusDays(1);
        List<Sprint> created = new ArrayList<>();
        int orderNumber = sprints.size();
        while (!start.plusDays(duration - 1L).isAfter(release.getEndDate())) {
            created.add(newSprint(release, ++orderNumber, 0, start, start.plusDays(duration - 1L)));
            start = start.plusDays(duration);
        }
        if (created.isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.NO_ROOM_FOR_SPRINT);
        }
        int number = planning.reserveSprintNumbers(projectId, created.size());
        for (Sprint sprint : created) {
            sprint.setNumber(number++);
        }
        sprintRepository.saveAll(created);
        return assembler.toDtos(created);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public SprintDto update(Long projectId, Long id, SprintRequest request) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, id);
        requireChangeableDates(sprint, request);
        if (sprint.getState() != TimeboxState.DONE) {
            LocalDate start = request.startDate();
            validateDates(sprint.getRelease(), start, request.endDate());
            List<Sprint> siblings = sprintRepository.findByReleaseIdOrderByOrderNumber(sprint.getRelease().getId());
            int index = siblings.indexOf(sprint);
            if (index > 0 && !start.isAfter(siblings.get(index - 1).getEndDate())) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_OVERLAP);
            }
            if (index < siblings.size() - 1 && !request.endDate().isBefore(siblings.get(index + 1).getStartDate())) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_OVERLAP);
            }
            sprint.setStartDate(start);
            sprint.setEndDate(request.endDate());
        }
        sprint.setGoal(request.goal());
        sprint.setDeliveredVersion(request.deliveredVersion());
        sprint.setRetrospective(request.retrospective());
        sprint.setDoneDefinition(request.doneDefinition());
        return assembler.toDtos(List.of(sprint)).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, id);
        requireState(sprint, TimeboxState.WAIT);
        planning.sendToBacklog(projectId, storyRepository.findSprintBucket(id),
                cause(StateChangeCause.Kind.SPRINT_DELETED, sprint));
        taskRepository.deleteAll(taskRepository.findBySprintIdAndStoryIsNull(id));
        List<Sprint> remaining = rankingService.without(
                sprintRepository.findByReleaseIdOrderByOrderNumber(sprint.getRelease().getId()), sprint);
        sprintRepository.delete(sprint);
        rankingService.assign(remaining, Sprint::setOrderNumber);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public SprintDto activate(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, id);
        requireState(sprint, TimeboxState.WAIT);
        Release release = sprint.getRelease();
        if (release.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
        if (release.getState() == TimeboxState.WAIT) {
            releaseService.activate(projectId, release.getId());
        }
        List<Sprint> timeline = sprintRepository.findByProject(projectId);
        int index = timeline.indexOf(sprint);
        Sprint previous = index > 0 ? timeline.get(index - 1) : null;
        if (previous != null && previous.getRelease().getId().equals(release.getId())
                && previous.getState() != TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_SPRINT_STATE);
        }
        requireNoOtherInProgress(projectId, id);

        planning.refreshCapacity(sprint);
        List<Story> stories = storyRepository.findSprintBucket(id);
        Instant now = Instant.now(clock);
        StateChangeCause started = cause(StateChangeCause.Kind.SPRINT_STARTED, sprint);
        for (Story story : stories) {
            if (story.getState() == StoryState.PLANNED) {
                transitions.change(story, StoryState.IN_PROGRESS, started);
                story.setInProgressAt(now);
            }
        }
        sprint.setInitialRemainingTime(taskRepository.sumEstimationBySprint(id).orElse(BigDecimal.ZERO));
        if (previous != null && (sprint.getDoneDefinition() == null || sprint.getDoneDefinition().isBlank())) {
            sprint.setDoneDefinition(previous.getDoneDefinition());
        }
        sprint.setState(TimeboxState.IN_PROGRESS);
        sprint.setInProgressAt(now);
        snapshots.record(sprint);
        flows.record(sprint, SprintFlow.Kind.ACTIVATION);
        SprintDto dto = assembler.toDtos(List.of(sprint)).getFirst();
        events.timebox(TimeboxChangedEvent.Kind.SPRINT, TimeboxChangedEvent.Change.ACTIVATED, projectId, id, dto);
        return dto;
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public SprintDto close(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, id);
        requireState(sprint, TimeboxState.IN_PROGRESS);
        snapshots.record(sprint);
        List<Story> stories = storyRepository.findSprintBucket(id);
        List<Story> unfinished = PlanningSupport.openStories(stories, null);
        List<Story> done = PlanningSupport.doneStories(stories, null);
        List<Task> urgent = taskRepository.findBySprintIdAndStoryIsNull(id).stream()
                .filter(task -> task.getType() == TaskType.URGENT && task.getState() != TaskState.DONE)
                .toList();
        Sprint next = nextSprint(sprint);
        if (next == null) {
            planning.sendToBacklog(projectId, unfinished, cause(StateChangeCause.Kind.SPRINT_CLOSED, sprint));
            urgent.forEach(planning::finishTask);
        } else {
            moveToNext(next, unfinished, urgent, cause(StateChangeCause.Kind.SPRINT_CLOSED, sprint));
        }
        sprint.setVelocity(done.stream().map(Story::getEffort).filter(effort -> effort != null)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        sprint.setState(TimeboxState.DONE);
        sprint.setDoneAt(Instant.now(clock));
        planning.assignRanks(List.of(), done);
        flows.record(sprint, SprintFlow.Kind.CLOSE);
        SprintDto dto = assembler.toDtos(List.of(sprint)).getFirst();
        events.timebox(TimeboxChangedEvent.Kind.SPRINT, TimeboxChangedEvent.Change.CLOSED, projectId, id, dto);
        return dto;
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public SprintDto reopen(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, id);
        requireState(sprint, TimeboxState.DONE);
        if (sprint.getRelease().getState() != TimeboxState.IN_PROGRESS) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
        Sprint next = nextSprint(sprint);
        if (next != null && next.getState() != TimeboxState.WAIT) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_SPRINT_STATE);
        }
        requireNoOtherInProgress(projectId, id);
        sprint.setState(TimeboxState.IN_PROGRESS);
        sprint.setDoneAt(null);
        snapshots.record(sprint);
        flows.removeClose(sprint);
        return assembler.toDtos(List.of(sprint)).getFirst();
    }

    private void moveToNext(Sprint next, List<Story> unfinished, List<Task> urgent, StateChangeCause cause) {
        List<Story> nextBucket = storyRepository.findSprintBucket(next.getId());
        List<Story> ordered = dependencyFirst(unfinished);
        ordered.addAll(PlanningSupport.openStories(nextBucket, null));
        Instant now = Instant.now();
        for (Story story : unfinished) {
            story.setSprint(next);
            transitions.change(story, StoryState.PLANNED, cause);
            story.setPlannedAt(now);
            story.setInProgressAt(null);
        }
        planning.followStories(unfinished, next);
        planning.assignRanks(ordered, PlanningSupport.doneStories(nextBucket, null));
        int rank = taskRepository.findBySprintIdAndStoryIsNull(next.getId()).stream()
                .filter(task -> task.getType() == TaskType.URGENT && task.getState() == TaskState.TODO)
                .mapToInt(Task::getRank).max().orElse(0);
        for (Task task : urgent) {
            task.setSprint(next);
            planning.resetToTodo(task);
            task.setRank(++rank);
        }
        planning.refreshCapacity(next);
    }

    private static StateChangeCause cause(StateChangeCause.Kind kind, Sprint sprint) {
        return new StateChangeCause(kind, String.valueOf(sprint.getOrderNumber()));
    }

    private static List<Story> dependencyFirst(List<Story> stories) {
        List<Story> ordered = new ArrayList<>();
        List<Story> pending = new ArrayList<>(stories);
        while (!pending.isEmpty()) {
            Story ready = pending.stream()
                    .filter(story -> story.getDependsOn() == null
                            || PlanningSupport.indexOfId(pending, story.getDependsOn().getId()) < 0)
                    .findFirst().orElse(pending.getFirst());
            pending.remove(ready);
            ordered.add(ready);
        }
        return ordered;
    }

    private Sprint nextSprint(Sprint sprint) {
        List<Sprint> siblings = sprintRepository.findByReleaseIdOrderByOrderNumber(sprint.getRelease().getId());
        int index = siblings.indexOf(sprint);
        return index < siblings.size() - 1 ? siblings.get(index + 1) : null;
    }

    private void requireNoOtherInProgress(Long projectId, Long id) {
        if (sprintRepository.existsByReleaseProjectIdAndStateAndIdNot(projectId, TimeboxState.IN_PROGRESS, id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ANOTHER_SPRINT_IN_PROGRESS);
        }
    }

    private void validateDates(Release release, LocalDate start, LocalDate end) {
        if (end.isBefore(start)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DATES,
                    "The end date cannot be before the start date");
        }
        if (start.isBefore(release.getStartDate()) || end.isAfter(release.getEndDate())) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_DATES,
                    "The sprint must be within its release");
        }
    }

    private void requireReleaseOpen(Release release) {
        if (release.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
    }

    private void requireState(Sprint sprint, TimeboxState expected) {
        if (sprint.getState() != expected) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_SPRINT_STATE);
        }
    }

    // Compared with the stored dates: partial updates (MCP, the edit dialog) re-send the kept values.
    private static void requireChangeableDates(Sprint sprint, SprintRequest request) {
        boolean startChanged = !request.startDate().equals(sprint.getStartDate());
        boolean endChanged = !request.endDate().equals(sprint.getEndDate());
        if (sprint.getState() == TimeboxState.DONE && (startChanged || endChanged)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_DATES_LOCKED,
                    "The dates of a done sprint cannot change");
        }
        if (sprint.getState() == TimeboxState.IN_PROGRESS && startChanged) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_DATES_LOCKED,
                    "The start date of a sprint in progress cannot change");
        }
    }

    private Sprint newSprint(Release release, int orderNumber, int number, LocalDate start, LocalDate end) {
        Sprint sprint = new Sprint();
        sprint.setRelease(release);
        sprint.setProjectId(release.getProject().getId());
        sprint.setOrderNumber(orderNumber);
        sprint.setNumber(number);
        sprint.setStartDate(start);
        sprint.setEndDate(end);
        return sprint;
    }

    private Release findRelease(Long projectId, Long releaseId) {
        return releaseRepository.findByIdAndProjectId(releaseId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RELEASE_NOT_FOUND));
    }
}
