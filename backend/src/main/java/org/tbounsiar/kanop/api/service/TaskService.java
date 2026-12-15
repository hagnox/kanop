// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.event.ItemChange;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectPreferences;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

@Service
@RequiredArgsConstructor
public class TaskService {

    private final ProjectTypeGuard projectType;
    private final BoardColumnService columns;
    private final TaskRepository taskRepository;
    private final SprintRepository sprintRepository;
    private final StoryRepository storyRepository;
    private final UserRepository userRepository;
    private final RankingService rankingService;
    private final PlanningSupport planning;
    private final StoryPlanningService storyPlanning;
    private final ProjectSecurity security;
    private final SprintSnapshotService snapshots;
    private final TaskTransitions transitions;
    private final DomainEvents events;
    private final TagCatalog tagCatalog;
    private final TaskAssembler taskAssembler;
    private final ProjectPreferencesService preferences;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<TaskDto> listBySprint(Long projectId, Long sprintId) {
        projectType.requireScrum(projectId);
        Sprint sprint = planning.findSprint(projectId, sprintId);
        Comparator<Task> board = Comparator
                .comparing((Task task) -> task.getStory() == null ? Integer.MAX_VALUE : task.getStory().getRank())
                .thenComparing(Task::getType).thenComparing(Task::getState).thenComparingInt(Task::getRank)
                .thenComparing(Task::getId);
        return taskAssembler.toDtos(taskRepository.findDetailedBySprint(sprint.getId()).stream().sorted(board).toList());
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<TaskDto> listByStory(Long projectId, Long storyId) {
        Story story = findStory(projectId, storyId);
        return taskAssembler.toDtos(taskRepository.findDetailedByStory(story.getId()).stream()
                .sorted(Comparator.comparing(Task::getState).thenComparingInt(Task::getRank)
                        .thenComparing(Task::getId))
                .toList());
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public TaskDto get(Long projectId, Long id) {
        return taskAssembler.toDto(find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto createForStory(Long projectId, Long storyId, TaskRequest request) {
        return createForStory(projectId, storyId, request, null);
    }

    /** Same as a manual creation, for a template task bound to a repository of the project (or null). */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto createForStory(Long projectId, Long storyId, TaskRequest request, ScmRepository repository) {
        Project project = planning.lockProject(projectId);
        Story story = findStory(projectId, storyId);
        if (story.getState() == StoryState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        requireSprintOpen(story.getSprint());
        Task task = newTask(project, request, TaskType.STORY);
        task.setStory(story);
        task.setSprint(story.getSprint());
        task.setRepository(repository);
        task.setRank(taskRepository.findMaxRankInStory(storyId, TaskState.TODO).orElse(0) + 1);
        taskRepository.save(task);
        snapshots.record(task.getSprint());
        return publish(task, ItemChange.CREATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto createForSprint(Long projectId, Long sprintId, TaskRequest request) {
        projectType.requireScrum(projectId);
        Project project = planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, sprintId);
        if (request.type() == null || request.type() == TaskType.STORY) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "A sprint task must be RECURRENT or URGENT");
        }
        requireSprintOpen(sprint);
        Task task = newTask(project, request, request.type());
        task.setSprint(sprint);
        task.setRank(taskRepository.findMaxRankInSprint(sprintId, request.type(), TaskState.TODO).orElse(0) + 1);
        taskRepository.save(task);
        snapshots.record(sprint);
        return publish(task, ItemChange.CREATED);
    }

    /**
     * Legacy "Copy from previous sprint": the recurrent tasks of the sprint just before this one
     * (release order, then sprint order) are added as new to-do tasks, with their initial
     * estimation and responsible.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public List<TaskDto> copyRecurrent(Long projectId, Long sprintId) {
        projectType.requireScrum(projectId);
        Project project = planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, sprintId);
        requireSprintOpen(sprint);
        List<Sprint> sprints = sprintRepository.findByProject(projectId);
        int index = sprints.stream().map(Sprint::getId).toList().indexOf(sprintId);
        if (index <= 0) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.NO_PREVIOUS_SPRINT);
        }
        List<Task> recurrent = taskRepository.findBySprintIdOrderByRank(sprints.get(index - 1).getId()).stream()
                .filter(task -> task.getType() == TaskType.RECURRENT)
                .toList();
        if (recurrent.isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.NO_RECURRENT_TASK);
        }
        int rank = taskRepository.findMaxRankInSprint(sprintId, TaskType.RECURRENT, TaskState.TODO).orElse(0);
        List<TaskDto> copies = new ArrayList<>();
        for (Task source : recurrent) {
            BigDecimal estimation = source.getInitialEstimation() != null ? source.getInitialEstimation()
                    : source.getEstimation();
            Task task = newTask(project, new TaskRequest(source.getName(), source.getDescription(), source.getNotes(),
                    estimation, source.getColor(), TaskType.RECURRENT,
                    tagCatalog.usable(project.getId(), Tags.names(source.getTags()))), TaskType.RECURRENT);
            task.setSprint(sprint);
            task.setResponsible(source.getResponsible());
            task.setRank(++rank);
            taskRepository.save(task);
            copies.add(publish(task, ItemChange.CREATED));
        }
        snapshots.record(sprint);
        return copies;
    }

    /**
     * Legacy task copy: a to-do task at the end of the same story or sprint lane, with the name, texts,
     * colour, tags and responsible of the source (the creator instead when tasks go to their creator).
     * The time spent, the estimation and the history start afresh.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto copy(Long projectId, Long id) {
        Project project = planning.lockProject(projectId);
        Task source = find(projectId, id);
        requireSprintOpen(source.getSprint());
        Story story = source.getStory();
        if (story != null && story.getState() == StoryState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        Task task = newTask(project, new TaskRequest(source.getName(), source.getDescription(), source.getNotes(),
                null, source.getColor(), source.getType(),
                tagCatalog.usable(projectId, Tags.names(source.getTags()))), source.getType());
        if (task.getResponsible() == null) {
            task.setResponsible(source.getResponsible());
        }
        task.setStory(story);
        task.setSprint(source.getSprint());
        task.setRank((story != null ? taskRepository.findMaxRankInStory(story.getId(), TaskState.TODO)
                : taskRepository.findMaxRankInSprint(source.getSprint().getId(), source.getType(), TaskState.TODO))
                .orElse(0) + 1);
        taskRepository.save(task);
        snapshots.record(task.getSprint());
        return publish(task, ItemChange.CREATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto update(Long projectId, Long id, TaskRequest request) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        requireSprintOpen(task.getSprint());
        task.setName(request.name());
        task.setDescription(request.description());
        task.setNotes(request.notes());
        task.setColor(request.color());
        tagCatalog.replace(task.getProject().getId(), task.getTags(), request.tags());
        if (task.getState() != TaskState.DONE) {
            task.setEstimation(remaining(request.estimation()));
        }
        snapshots.record(task.getSprint());
        return publish(task, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.canDeleteTask(#projectId, #id)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        if (!security.mayDeleteTask(projectId, task)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        requireSprintOpen(task.getSprint());
        Sprint sprint = task.getSprint();
        List<Task> remaining = rankingService.without(bucket(task, task.getState()), task);
        events.item(CommentTargetType.TASK, ItemChange.DELETED, projectId, task.getId(), taskAssembler.toDto(task));
        taskRepository.delete(task);
        rankingService.assign(remaining, Task::setRank);
        snapshots.record(sprint);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.canChangeTaskState(#projectId, #id)")
    @Transactional
    public TaskDto setState(Long projectId, Long id, TaskState target, Integer rank) {
        return moveTask(projectId, id, target, rank, null, null, null);
    }

    /**
     * Moves a task to a state, or to a column of the Scrum board: the column's category is the new
     * state, and a move between two columns of the same category only changes the column. With a
     * story id the task moves into that story's row, with a lane (URGENT or RECURRENT) into that
     * sprint lane; the rank is applied in the target row and both rows are renumbered.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.canChangeTaskState(#projectId, #id)")
    @Transactional
    public TaskDto setState(Long projectId, Long id, TaskState state, Integer rank, Long columnId, Long storyId,
                            TaskType lane) {
        return moveTask(projectId, id, state, rank, columnId, storyId, lane);
    }

    private TaskDto moveTask(Long projectId, Long id, TaskState state, Integer rank, Long columnId, Long storyId,
                             TaskType lane) {
        boolean relocate = storyId != null || lane != null;
        if (storyId != null && lane != null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "Provide at most one of storyId and type");
        }
        if (lane == TaskType.STORY) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The target type must be URGENT or RECURRENT; use storyId to move a task into a story");
        }
        boolean kanban = projectType.isKanban(projectId);
        if (columnId != null || relocate) {
            projectType.requireScrum(projectId);
        }
        planning.lockProject(projectId);
        BoardColumn column = columnId == null ? null : columns.resolve(projectId, BoardType.SCRUM, columnId);
        TaskState target = column == null ? state : TaskState.valueOf(column.getCategory().name());
        Task task = find(projectId, id);
        if (!security.mayChangeTaskState(projectId, task)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        requireSprintOpen(task.getSprint());
        Sprint sprint = task.getSprint();
        if (!kanban && (sprint == null || sprint.getState() != TimeboxState.IN_PROGRESS)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_NOT_IN_PROGRESS);
        }
        Story targetStory = relocate ? targetStory(projectId, task, storyId) : null;
        boolean relink = relocate && (storyId != null ? task.getStory() != targetStory : task.getType() != lane);
        boolean stateChanges = target != task.getState();
        if (!stateChanges && !relink) {
            if (column != null) {
                task.setBoardColumn(column);
            }
            if (rank != null) {
                moveInBucket(task, rank);
            }
            return taskAssembler.toDto(task);
        }
        Story story = task.getStory();
        if (story != null && story.getState() == StoryState.DONE && (relink || target != TaskState.DONE)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        if (stateChanges || column != null) {
            task.setBoardColumn(column);
        }
        TaskState source = task.getState();
        List<Task> sourceBucket = bucket(task, source);
        if (relink) {
            task.setStory(targetStory);
            task.setType(storyId != null ? TaskType.STORY : lane);
        }
        List<Task> targetBucket = bucket(task, target);
        if (!stateChanges) {
            requireUrgentRoom(task, target, preferences.current(projectId));
            rankingService.assign(rankingService.without(sourceBucket, task), Task::setRank);
            int position = rank == null ? targetBucket.size() + 1 : rank;
            rankingService.assign(rankingService.moved(targetBucket, task, position), Task::setRank);
            snapshots.record(sprint);
            return publish(task, ItemChange.UPDATED);
        }
        ProjectPreferences rules = preferences.current(projectId);
        requireUrgentRoom(task, target, rules);
        boolean assigned = task.getResponsible() == null && (target == TaskState.IN_PROGRESS
                ? rules.isAssignOnBeginTask() : !security.poOrSmWritable(projectId));
        if (assigned) {
            task.setResponsible(userRepository.getReferenceById(CurrentUser.id()));
        }
        switch (target) {
            case IN_PROGRESS -> {
                if (source == TaskState.DONE) {
                    task.setEstimation(task.getInitialEstimation());
                    task.setDoneAt(null);
                }
                task.setInProgressAt(Instant.now());
                task.setInitialEstimation(task.getEstimation());
            }
            case TODO -> {
                if (source == TaskState.DONE) {
                    task.setEstimation(task.getInitialEstimation());
                    task.setDoneAt(null);
                }
                planning.resetToTodo(task);
            }
            case DONE -> planning.finishTask(task);
        }
        transitions.change(task, target);
        rankingService.assign(rankingService.without(sourceBucket, task), Task::setRank);
        int position = rank == null ? targetBucket.size() + 1 : rank;
        rankingService.assign(rankingService.moved(targetBucket, task, position), Task::setRank);
        if (target == TaskState.DONE) {
            completeStoryIfFinished(task, rules);
        }
        snapshots.record(sprint);
        return relink || assigned ? publish(task, ItemChange.UPDATED) : taskAssembler.toDto(task);
    }

    /**
     * Moves an unfinished task under another open story of the project, wherever that story is planned. The task
     * follows the story's sprint and goes to the end of its list; it keeps its state only when it lands in a running
     * sprint (or under a story of the board in a Kanban project), and starts over from TODO otherwise, as the tasks of an unplanned story do.
     * Who may move it is who may move it between rows of the board, as it may change its state.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.canChangeTaskState(#projectId, #id)")
    @Transactional
    public TaskDto moveToStory(Long projectId, Long id, Long storyId) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        if (!security.mayChangeTaskState(projectId, task)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        requireSprintOpen(task.getSprint());
        if (task.getState() == TaskState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_TASK_STATE, "A done task cannot move");
        }
        Story target = findStory(projectId, storyId);
        if (target.getState() == StoryState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        Story source = task.getStory();
        if (source != null && source.getId().equals(target.getId())) {
            return taskAssembler.toDto(task);
        }
        if (source != null && source.getState() == StoryState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        Sprint sourceSprint = task.getSprint();
        Sprint targetSprint = target.getSprint();
        boolean keepsState = projectType.isKanban(projectId)
                ? KanbanService.onBoard(target)
                : targetSprint != null && targetSprint.getState() == TimeboxState.IN_PROGRESS;
        List<Task> sourceBucket = bucket(task, task.getState());
        task.setStory(target);
        task.setType(TaskType.STORY);
        task.setSprint(targetSprint);
        if (!keepsState && task.getState() != TaskState.TODO) {
            task.setBoardColumn(null);
            planning.resetToTodo(task);
        }
        List<Task> targetBucket = bucket(task, task.getState());
        rankingService.assign(rankingService.without(sourceBucket, task), Task::setRank);
        rankingService.assign(rankingService.moved(targetBucket, task, targetBucket.size() + 1), Task::setRank);
        if (source != null) {
            completeIfFinished(source, preferences.current(projectId));
        }
        snapshots.record(sourceSprint);
        if (targetSprint != null && (sourceSprint == null || !targetSprint.getId().equals(sourceSprint.getId()))) {
            snapshots.record(targetSprint);
        }
        return publish(task, ItemChange.UPDATED);
    }

    // The story row a task is dropped into must be an open story of the task's own sprint; null for a lane.
    private Story targetStory(Long projectId, Task task, Long storyId) {
        if (storyId == null) {
            return null;
        }
        Story story = findStory(projectId, storyId);
        if (story.getSprint() == null || task.getSprint() == null
                || !story.getSprint().getId().equals(task.getSprint().getId())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_NOT_IN_SPRINT);
        }
        if (story.getState() == StoryState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_DONE);
        }
        return story;
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto setEstimation(Long projectId, Long id, BigDecimal estimation) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        requireSprintOpen(task.getSprint());
        if (task.getState() == TaskState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_TASK_STATE);
        }
        if (task.getState() == TaskState.IN_PROGRESS && estimation.signum() == 0) {
            List<Task> sourceBucket = bucket(task, TaskState.IN_PROGRESS);
            List<Task> targetBucket = bucket(task, TaskState.DONE);
            planning.finishTask(task);
            rankingService.assign(rankingService.without(sourceBucket, task), Task::setRank);
            rankingService.assign(rankingService.moved(targetBucket, task, targetBucket.size() + 1), Task::setRank);
            completeStoryIfFinished(task, preferences.current(projectId));
        } else {
            task.setEstimation(remaining(estimation));
        }
        snapshots.record(task.getSprint());
        return publish(task, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public List<TaskDto> rank(Long projectId, Long id, int rank) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        requireSprintOpen(task.getSprint());
        return taskAssembler.toDtos(moveInBucket(task, rank));
    }

    @PreAuthorize("@security.visible(#projectId) and (@security.teamWritable(#projectId) "
            + "or @security.poWritable(#projectId))")
    @Transactional
    public TaskDto take(Long projectId, Long id) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        requireOpen(task);
        Long callerId = CurrentUser.id();
        if (task.getResponsible() != null) {
            // Taking over a held task would hide the change from its holder: release it first.
            if (!task.getResponsible().getId().equals(callerId)) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TASK_HELD,
                        "The task is held by another member: it must be released first");
            }
            return taskAssembler.toDto(task);
        }
        task.setResponsible(userRepository.getReferenceById(callerId));
        return publish(task, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and (@security.isTaskResponsible(#projectId, #id) "
            + "or @security.poOrSmWritable(#projectId))")
    @Transactional
    public TaskDto release(Long projectId, Long id) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        if (!security.mayReleaseTask(projectId, task)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        requireOpen(task);
        task.setResponsible(null);
        return publish(task, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public TaskDto setBlocked(Long projectId, Long id, boolean blocked) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        requireOpen(task);
        task.setBlocked(blocked);
        return publish(task, ItemChange.UPDATED);
    }

    private void requireOpen(Task task) {
        requireSprintOpen(task.getSprint());
        if (task.getState() == TaskState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_TASK_STATE);
        }
    }

    /**
     * The delete rules (who may delete, open sprint) checked alone, for an action that ends with deleting the task
     * and must be refused before it changes or publishes anything else.
     */
    void requireDeletable(Long projectId, Long id) {
        planning.lockProject(projectId);
        Task task = find(projectId, id);
        if (!security.mayDeleteTask(projectId, task)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        requireSprintOpen(task.getSprint());
    }

    private void requireSprintOpen(Sprint sprint) {
        if (sprint != null && sprint.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_DONE);
        }
    }

    /** Legacy limitUrgentTasks: counts the sprint's urgent tasks in progress, the moved one excluded. */
    private void requireUrgentRoom(Task task, TaskState target, ProjectPreferences rules) {
        int limit = rules.getUrgentTaskLimit();
        if (limit == 0 || task.getType() != TaskType.URGENT || target != TaskState.IN_PROGRESS
                || task.getSprint() == null) {
            return;
        }
        long inProgress = taskRepository.countBySprintIdAndTypeAndStateAndIdNot(task.getSprint().getId(),
                TaskType.URGENT, TaskState.IN_PROGRESS, task.getId());
        if (inProgress >= limit) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.URGENT_TASK_LIMIT,
                    "The limit of urgent tasks in progress (" + limit + ") has been reached");
        }
    }

    private void completeStoryIfFinished(Task task, ProjectPreferences rules) {
        completeIfFinished(task.getStory(), rules);
    }

    private void completeIfFinished(Story story, ProjectPreferences rules) {
        if (!rules.isAutoDoneStory() || story == null || story.getSprint() == null
                || story.getState() != StoryState.IN_PROGRESS) {
            return;
        }
        // A story left without tasks by a move is not finished: it has nothing done either.
        List<Task> tasks = taskRepository.findByStoryIdOrderByRank(story.getId());
        boolean allDone = !tasks.isEmpty() && tasks.stream().allMatch(sibling -> sibling.getState() == TaskState.DONE);
        if (allDone) {
            storyPlanning.completeStory(story);
        }
    }

    private List<Task> moveInBucket(Task task, int rank) {
        List<Task> ordered = rankingService.moved(bucket(task, task.getState()), task, rank);
        rankingService.assign(ordered, Task::setRank);
        return ordered;
    }

    private List<Task> bucket(Task task, TaskState state) {
        return task.getStory() != null
                ? taskRepository.findStoryBucket(task.getStory().getId(), state)
                : taskRepository.findSprintBucket(task.getSprint().getId(), task.getType(), state);
    }

    private Task newTask(Project project, TaskRequest request, TaskType type) {
        Task task = new Task();
        task.setProject(project);
        task.setUid(taskRepository.findMaxUid(project.getId()).orElse(0) + 1);
        task.setType(type);
        task.setState(TaskState.TODO);
        task.setCreator(userRepository.getReferenceById(CurrentUser.id()));
        if (preferences.current(project.getId()).isAssignOnCreateTask()) {
            task.setResponsible(task.getCreator());
        }
        task.setName(request.name());
        task.setDescription(request.description());
        task.setNotes(request.notes());
        task.setEstimation(remaining(request.estimation()));
        task.setColor(request.color());
        tagCatalog.replace(task.getProject().getId(), task.getTags(), request.tags());
        return task;
    }

    private static BigDecimal remaining(BigDecimal estimation) {
        return estimation == null || estimation.signum() == 0 ? null : estimation;
    }

    private TaskDto publish(Task task, ItemChange change) {
        TaskDto dto = taskAssembler.toDto(task);
        events.item(CommentTargetType.TASK, change, task.getProject().getId(), task.getId(), dto);
        return dto;
    }

    private Task find(Long projectId, Long id) {
        return taskRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TASK_NOT_FOUND));
    }

    private Story findStory(Long projectId, Long storyId) {
        return storyRepository.findByIdAndProjectId(storyId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
    }
}
