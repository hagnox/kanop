// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AutoPlanRequest;
import org.tbounsiar.kanop.api.dto.PlanRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.AcceptanceTestRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

import static org.tbounsiar.kanop.api.model.StoryState.DONE;
import static org.tbounsiar.kanop.api.model.StoryState.ESTIMATED;
import static org.tbounsiar.kanop.api.model.StoryState.IN_PROGRESS;
import static org.tbounsiar.kanop.api.model.StoryState.PLANNED;

@Service
@RequiredArgsConstructor
public class StoryPlanningService {

    private final ProjectTypeGuard projectType;
    private final StoryRepository storyRepository;
    private final SprintRepository sprintRepository;
    private final TaskRepository taskRepository;
    private final AcceptanceTestRepository acceptanceTestRepository;
    private final RankingService rankingService;
    private final StoryAssembler assembler;
    private final PlanningSupport planning;
    private final SprintSnapshotService snapshots;
    private final StoryTransitions transitions;
    private final TeamVelocity teamVelocity;

    /**
     * Legacy "Shift to next sprint": a planned or started story moves to the top of the sprint
     * that follows its own (release order, then sprint order).
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryDto shiftToNext(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        Story story = find(projectId, id);
        requireState(story, PLANNED, IN_PROGRESS);
        List<Long> sprints = sprintRepository.findByProject(projectId).stream().map(Sprint::getId).toList();
        int index = sprints.indexOf(story.getSprint().getId());
        if (index < 0 || index == sprints.size() - 1) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.NO_NEXT_SPRINT);
        }
        return plan(projectId, id, new PlanRequest(sprints.get(index + 1), 1));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryDto plan(Long projectId, Long id, PlanRequest request) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, ESTIMATED, PLANNED, IN_PROGRESS);
        Sprint target = planning.findSprint(projectId, request.sprintId());
        if (target.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_DONE);
        }
        DependencyConflict conflict = dependencyConflict(story, target);
        if (conflict != null) {
            throw DependencyRefusal.of(conflict.code(), conflict.blocking());
        }

        Sprint source = story.getSprint();
        boolean moved = source != null && !source.getId().equals(target.getId());
        List<Story> targetBucket = storyRepository.findSprintBucket(target.getId());
        if (moved) {
            planning.compactSprint(source, story);
        }
        List<Story> open = PlanningSupport.openStories(targetBucket, story);
        int rank = request.rank() == null ? open.size() + 1 : request.rank();
        List<Story> ordered = rankingService.moved(open, story, rank);
        planning.checkDependencyOrder(story, ordered);

        boolean started = target.getState() == TimeboxState.IN_PROGRESS;
        boolean wasStarted = story.getState() == IN_PROGRESS;
        story.setSprint(target);
        transitions.change(story, started ? IN_PROGRESS : PLANNED);
        if (source == null || moved) {
            story.setPlannedAt(Instant.now());
        }
        if (!started) {
            story.setInProgressAt(null);
        } else if (!wasStarted) {
            story.setInProgressAt(Instant.now());
        }
        if (source == null || moved) {
            planning.followStories(List.of(story), target);
        }
        planning.assignRanks(ordered, PlanningSupport.doneStories(targetBucket, story));
        if (source == null) {
            planning.compactBacklog(projectId);
        }
        planning.refreshCapacity(target);
        if (moved) {
            planning.refreshCapacity(source);
            snapshots.record(source);
        }
        snapshots.record(target);
        return assembler.toDto(story);
    }

    /**
     * Legacy auto planning: estimated backlog stories are taken by rank and appended to a waiting
     * sprint while its planned effort stays within the planned velocity. The first story that does
     * not fit ends the run, except in a sprint without effort, which always takes one story. A story
     * whose dependency is not planned in time is skipped (legacy failed the whole run).
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public List<StoryDto> autoPlan(Long projectId, Long sprintId, AutoPlanRequest request) {
        projectType.requireScrum(projectId);
        Project project = planning.lockProject(projectId);
        Sprint target = planning.findSprint(projectId, sprintId);
        if (target.getState() != TimeboxState.WAIT) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_SPRINT_STATE);
        }
        return assembler.toDtos(fill(projectId, List.of(target), plannedVelocity(project, request)));
    }

    /**
     * Legacy release auto planning: the same run over the waiting sprints of the release in order. A
     * story that does not fit the current sprint moves the run to the next one; the run ends when no
     * waiting sprint is left. The sprint in progress and the done ones are not touched.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public List<StoryDto> autoPlanRelease(Long projectId, Long releaseId, AutoPlanRequest request) {
        projectType.requireScrum(projectId);
        Project project = planning.lockProject(projectId);
        List<Sprint> waiting = waitingSprints(projectId, releaseId);
        return assembler.toDtos(fill(projectId, waiting, plannedVelocity(project, request)));
    }

    private BigDecimal plannedVelocity(Project project, AutoPlanRequest request) {
        BigDecimal plannedVelocity = request.plannedVelocity() != null ? request.plannedVelocity()
                : teamVelocity.of(project.getTeam().getId());
        if (plannedVelocity == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "plannedVelocity is required while no sprint of the team is closed");
        }
        return plannedVelocity;
    }

    private List<Sprint> waitingSprints(Long projectId, Long releaseId) {
        Release release = planning.findRelease(projectId, releaseId);
        if (release.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_RELEASE_STATE);
        }
        return sprintRepository.findByReleaseIdOrderByOrderNumber(releaseId).stream()
                .filter(sprint -> sprint.getState() == TimeboxState.WAIT)
                .toList();
    }

    /** Plans estimated backlog stories by rank into the sprints, filled one after the other. */
    private List<Story> fill(Long projectId, List<Sprint> targets, BigDecimal plannedVelocity) {
        List<SprintFill> fills = targets.stream()
                .map(sprint -> new SprintFill(sprint, storyRepository.findSprintBucket(sprint.getId())))
                .toList();
        int current = 0;
        List<Story> planned = new ArrayList<>();
        for (Story story : storyRepository.findBucket(projectId, List.of(ESTIMATED))) {
            if (story.getSprint() != null) {
                continue;
            }
            BigDecimal effort = effort(story);
            while (current < fills.size() && !fills.get(current).accepts(effort, plannedVelocity)) {
                current++;
            }
            if (current == fills.size()) {
                break;
            }
            SprintFill fill = fills.get(current);
            if (dependencyConflict(story, fill.sprint) != null) {
                continue;
            }
            story.setSprint(fill.sprint);
            transitions.change(story, PLANNED);
            story.setPlannedAt(Instant.now());
            story.setInProgressAt(null);
            fill.add(story, effort);
            planned.add(story);
        }
        if (planned.isEmpty()) {
            return List.of();
        }
        for (SprintFill fill : fills) {
            if (fill.selected.isEmpty()) {
                continue;
            }
            planning.followStories(fill.selected, fill.sprint);
            List<Story> open = PlanningSupport.openStories(fill.bucket, null);
            open.addAll(fill.selected);
            planning.assignRanks(open, PlanningSupport.doneStories(fill.bucket, null));
            planning.refreshCapacity(fill.sprint);
            snapshots.record(fill.sprint);
        }
        planning.compactBacklog(projectId);
        return planned;
    }

    /** A sprint being filled: its stories before the run, its planned effort and the stories added. */
    private static final class SprintFill {
        private final Sprint sprint;
        private final List<Story> bucket;
        private final boolean withoutEffort;
        private final List<Story> selected = new ArrayList<>();
        private BigDecimal points;

        private SprintFill(Sprint sprint, List<Story> bucket) {
            this.sprint = sprint;
            this.bucket = bucket;
            this.points = bucket.stream().map(StoryPlanningService::effort).reduce(BigDecimal.ZERO, BigDecimal::add);
            this.withoutEffort = points.signum() == 0;
        }

        private boolean accepts(BigDecimal effort, BigDecimal plannedVelocity) {
            return points.add(effort).compareTo(plannedVelocity) <= 0 || (withoutEffort && selected.isEmpty());
        }

        private void add(Story story, BigDecimal effort) {
            selected.add(story);
            points = points.add(effort);
        }
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryDto unplan(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, PLANNED, IN_PROGRESS);
        unplanStories(projectId, story.getSprint(), List.of(story));
        return assembler.toDto(story);
    }

    /** Legacy "Unplan all": every unfinished story of the sprint goes back to the top of the backlog. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public List<StoryDto> unplanAll(Long projectId, Long sprintId) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint source = planning.findSprint(projectId, sprintId);
        if (source.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_DONE);
        }
        List<Story> stories = PlanningSupport.openStories(storyRepository.findSprintBucket(sprintId), null);
        if (stories.isEmpty()) {
            return List.of();
        }
        unplanStories(projectId, source, stories);
        return assembler.toDtos(stories);
    }

    /**
     * Legacy release "Unplan all": the unfinished stories of the waiting sprints go back to the backlog,
     * from the last sprint to the first, so the backlog keeps the release order at its top. The sprint
     * in progress keeps its stories.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public List<StoryDto> unplanRelease(Long projectId, Long releaseId) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        List<Sprint> waiting = new ArrayList<>(waitingSprints(projectId, releaseId));
        Collections.reverse(waiting);
        List<Story> unplanned = new ArrayList<>();
        for (Sprint sprint : waiting) {
            List<Story> stories = PlanningSupport.openStories(storyRepository.findSprintBucket(sprint.getId()), null);
            if (!stories.isEmpty()) {
                unplanStories(projectId, sprint, stories);
                unplanned.addAll(stories);
            }
        }
        return assembler.toDtos(unplanned);
    }

    /** Stories unplanned together may depend on each other: only a dependent left planned blocks. */
    private void unplanStories(Long projectId, Sprint source, List<Story> stories) {
        Set<Long> ids = stories.stream().map(Story::getId).collect(Collectors.toSet());
        for (Story story : stories) {
            storyRepository.findByDependsOnId(story.getId()).stream()
                    .filter(dependent -> !ids.contains(dependent.getId())
                            && dependent.getSprint() != null
                            && dependent.getState().compareTo(PLANNED) >= 0
                            && !planning.before(dependent.getSprint(), source))
                    .findFirst()
                    .ifPresent(dependent -> {
                        throw DependencyRefusal.of(Code.DEPENDENT_STORY_PLANNED, dependent);
                    });
        }
        planning.compactSprint(source, stories);
        planning.sendToBacklog(projectId, stories);
        planning.refreshCapacity(source);
        snapshots.record(source);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryDto done(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, IN_PROGRESS);
        requireSprintInProgress(story.getSprint());
        completeStory(story);
        snapshots.record(story.getSprint());
        return assembler.toDto(story);
    }

    /**
     * Completes a story whose tasks are all done, for the forge rules. The team may do it as the legacy
     * rule already completes a story when a team member finishes its last task; marking a story done with
     * open tasks stays with the Product Owner and the Scrum Master ({@link #done}).
     */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public StoryDto completeWhenTasksDone(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, IN_PROGRESS);
        requireSprintInProgress(story.getSprint());
        if (taskRepository.findByStoryIdOrderByRank(id).stream().anyMatch(task -> task.getState() != TaskState.DONE)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE, "The story has open tasks");
        }
        completeStory(story);
        snapshots.record(story.getSprint());
        return assembler.toDto(story);
    }

    void completeStory(Story story) {
        Sprint sprint = story.getSprint();
        List<Story> bucket = storyRepository.findSprintBucket(sprint.getId());
        List<Task> tasks = taskRepository.findByStoryIdOrderByRank(story.getId());
        tasks.stream().filter(task -> task.getState() != TaskState.DONE).forEach(planning::finishTask);
        for (AcceptanceTest test : acceptanceTestRepository.findByStoryIdOrderByRank(story.getId())) {
            test.setState(AcceptanceTestState.SUCCESS);
        }
        transitions.change(story, DONE);
        story.setDoneAt(Instant.now());
        sprint.setVelocity(sprint.getVelocity().add(effort(story)));
        List<Story> done = PlanningSupport.doneStories(bucket, story);
        done.add(story);
        planning.assignRanks(PlanningSupport.openStories(bucket, story), done);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public StoryDto undone(Long projectId, Long id) {
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Story story = find(projectId, id);
        requireState(story, DONE);
        Sprint sprint = story.getSprint();
        requireSprintInProgress(sprint);
        List<Story> bucket = storyRepository.findSprintBucket(sprint.getId());
        transitions.change(story, IN_PROGRESS);
        story.setDoneAt(null);
        sprint.setVelocity(sprint.getVelocity().subtract(effort(story)).max(BigDecimal.ZERO));
        List<Story> open = PlanningSupport.openStories(bucket, story);
        open.add(story);
        planning.assignRanks(open, PlanningSupport.doneStories(bucket, story));
        snapshots.record(sprint);
        return assembler.toDto(story);
    }

    private DependencyConflict dependencyConflict(Story story, Sprint target) {
        Story dependency = story.getDependsOn();
        if (dependency != null && !planning.plannedInTime(dependency, target)) {
            return new DependencyConflict(Code.DEPENDENCY_NOT_PLANNED, dependency);
        }
        for (Story dependent : storyRepository.findByDependsOnId(story.getId())) {
            if (dependent.getSprint() != null && planning.before(dependent.getSprint(), target)) {
                return new DependencyConflict(Code.DEPENDENT_STORY_PLANNED, dependent);
            }
        }
        return null;
    }

    private record DependencyConflict(Code code, Story blocking) {
    }

    private void requireSprintInProgress(Sprint sprint) {
        if (sprint == null || sprint.getState() != TimeboxState.IN_PROGRESS) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_NOT_IN_PROGRESS);
        }
    }

    private void requireState(Story story, StoryState... allowed) {
        if (!Arrays.asList(allowed).contains(story.getState())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
        }
    }

    private static BigDecimal effort(Story story) {
        return story.getEffort() == null ? BigDecimal.ZERO : story.getEffort();
    }

    private Story find(Long projectId, Long id) {
        return storyRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
    }
}
