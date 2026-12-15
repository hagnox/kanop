// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

@Component
@RequiredArgsConstructor
public class PlanningSupport {

    static final List<StoryState> BACKLOG_STATES = List.of(StoryState.ACCEPTED, StoryState.ESTIMATED);

    private final ProjectRepository projectRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final SprintRepository sprintRepository;
    private final ReleaseRepository releaseRepository;
    private final RankingService rankingService;
    private final StoryTransitions transitions;
    private final TaskTransitions taskTransitions;

    public Project lockProject(Long projectId) {
        return projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }

    /** First of {@code count} new sprint numbers of the project; the project must be locked. */
    public int reserveSprintNumbers(Long projectId, int count) {
        projectRepository.reserveSprintNumbers(projectId, count);
        return projectRepository.findLastSprintNumber(projectId) - count + 1;
    }

    public Release findRelease(Long projectId, Long id) {
        return releaseRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RELEASE_NOT_FOUND));
    }

    public Sprint findSprint(Long projectId, Long id) {
        return sprintRepository.findByIdAndReleaseProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SPRINT_NOT_FOUND));
    }

    public void checkDependencyOrder(Story story, List<Story> ordered) {
        int position = ordered.indexOf(story);
        Story dependency = story.getDependsOn();
        if (dependency != null) {
            int dependencyPosition = indexOfId(ordered, dependency.getId());
            if (dependencyPosition >= 0 && dependencyPosition > position) {
                throw DependencyRefusal.of(Code.RANK_BREAKS_DEPENDENCY, dependency);
            }
        }
        for (Story dependent : storyRepository.findByDependsOnId(story.getId())) {
            int dependentPosition = indexOfId(ordered, dependent.getId());
            if (dependentPosition >= 0 && dependentPosition < position) {
                throw DependencyRefusal.of(Code.RANK_BREAKS_DEPENDENCY, dependent);
            }
        }
    }

    public static int indexOfId(List<Story> stories, Long id) {
        for (int index = 0; index < stories.size(); index++) {
            if (Objects.equals(stories.get(index).getId(), id)) {
                return index;
            }
        }
        return -1;
    }

    public static List<Story> openStories(List<Story> bucket, Story excluded) {
        return bucket.stream().filter(story -> story != excluded && story.getState() != StoryState.DONE)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    public static List<Story> doneStories(List<Story> bucket, Story excluded) {
        return bucket.stream().filter(story -> story != excluded && story.getState() == StoryState.DONE)
                .collect(Collectors.toCollection(ArrayList::new));
    }

    public void assignRanks(List<Story> open, List<Story> done) {
        List<Story> all = new ArrayList<>(open);
        all.addAll(done);
        rankingService.assign(all, Story::setRank);
    }

    public void compactSprint(Sprint sprint, Story removed) {
        compactSprint(sprint, List.of(removed));
    }

    public void compactSprint(Sprint sprint, Collection<Story> removed) {
        List<Story> remaining = storyRepository.findSprintBucket(sprint.getId()).stream()
                .filter(story -> !removed.contains(story)).toList();
        assignRanks(openStories(remaining, null), doneStories(remaining, null));
    }

    /** Renumbers the backlog from 1 once stories have left it. */
    public void compactBacklog(Long projectId) {
        rankingService.assign(backlog(projectId), Story::setRank);
    }

    /** Puts a story that has just entered the backlog at the given rank (clamped) and renumbers the backlog. */
    public void placeInBacklog(Story story, int rank) {
        rankingService.assign(rankingService.moved(backlog(story.getProject().getId()), story, rank), Story::setRank);
    }

    // Filtered on the in-memory state: a story changed in this transaction may not be flushed yet.
    private List<Story> backlog(Long projectId) {
        return storyRepository.findBucket(projectId, BACKLOG_STATES).stream()
                .filter(story -> BACKLOG_STATES.contains(story.getState()))
                .collect(Collectors.toCollection(ArrayList::new));
    }

    public void refreshCapacity(Sprint sprint) {
        if (sprint.getState() == TimeboxState.WAIT) {
            sprint.setCapacity(storyRepository.sumEffortBySprint(sprint.getId()).orElse(BigDecimal.ZERO));
        }
    }

    /** Whether a story of {@code target} may depend on {@code dependency}: done, or planned no later. */
    public boolean plannedInTime(Story dependency, Sprint target) {
        if (dependency.getState() == StoryState.DONE) {
            return true;
        }
        return dependency.getSprint() != null
                && (dependency.getState() == StoryState.PLANNED || dependency.getState() == StoryState.IN_PROGRESS)
                && !before(target, dependency.getSprint());
    }

    public boolean before(Sprint first, Sprint second) {
        int byRelease = Integer.compare(first.getRelease().getOrderNumber(), second.getRelease().getOrderNumber());
        return byRelease != 0 ? byRelease < 0 : first.getOrderNumber() < second.getOrderNumber();
    }

    public void sendToBacklog(Long projectId, List<Story> stories) {
        sendToBacklog(projectId, stories, null);
    }

    public void sendToBacklog(Long projectId, List<Story> stories, StateChangeCause cause) {
        if (stories.isEmpty()) {
            return;
        }
        List<Story> backlog = storyRepository.findBucket(projectId, BACKLOG_STATES);
        Map<Long, List<Task>> tasks = tasksOf(stories);
        for (Story story : stories) {
            transitions.change(story, StoryState.ESTIMATED, cause);
            story.setSprint(null);
            story.setPlannedAt(null);
            story.setInProgressAt(null);
            for (Task task : tasks.getOrDefault(story.getId(), List.of())) {
                if (task.getState() != TaskState.DONE) {
                    resetToTodo(task);
                    task.setSprint(null);
                }
            }
        }
        List<Story> ordered = new ArrayList<>(stories);
        ordered.addAll(backlog);
        rankingService.assign(ordered, Story::setRank);
    }

    public void followStories(List<Story> stories, Sprint target) {
        Map<Long, List<Task>> tasks = tasksOf(stories);
        for (Story story : stories) {
            for (Task task : tasks.getOrDefault(story.getId(), List.of())) {
                task.setSprint(target);
                if (task.getState() != TaskState.DONE && target.getState() != TimeboxState.IN_PROGRESS) {
                    resetToTodo(task);
                }
            }
        }
    }

    public void finishTask(Task task) {
        taskTransitions.change(task, TaskState.DONE);
        task.setEstimation(BigDecimal.ZERO);
        task.setBlocked(false);
        task.setDoneAt(Instant.now());
    }

    public void resetToTodo(Task task) {
        taskTransitions.change(task, TaskState.TODO);
        task.setInProgressAt(null);
        task.setInitialEstimation(null);
    }

    private Map<Long, List<Task>> tasksOf(Collection<Story> stories) {
        List<Long> ids = stories.stream().map(Story::getId).toList();
        return taskRepository.findByStoryIdIn(ids).stream()
                .collect(Collectors.groupingBy(task -> task.getStory().getId(), Collectors.toList()));
    }

    public static <T> Map<Long, T> index(List<T> values, Function<T, Long> key) {
        return values.stream().collect(Collectors.toMap(key, Function.identity()));
    }
}
