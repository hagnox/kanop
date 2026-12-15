// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.ScmRulesDto;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.ColumnCategory;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.RunAs;

/**
 * Moves the stories and tasks of verified forge events by the rules the project opted in to, while the forge
 * automation app is active in the project (otherwise the delivery is only recorded). Each move
 * goes through the regular service as the link's author, in its own transaction: the board rules and the
 * author's rights apply as for a move by hand, and a move they refuse is skipped, never forced. Moves are
 * forward only (a done item is never reopened). The forge event is recorded as the cause in the history.
 */
@Slf4j
@Service
public class AutomaticTransitions {

    // Tasks first: a merged review that finishes the last tasks of a story completes it through the task rule.
    private static final Comparator<ForgeTrigger> TASKS_FIRST = Comparator.comparing(trigger -> trigger.taskId() == null);

    private final ScmSettingsService settings;
    private final UserRepository userRepository;
    private final TaskRepository taskRepository;
    private final StoryRepository storyRepository;
    private final TaskService tasks;
    private final KanbanMoves kanbanMoves;
    private final StoryPlanningService storyPlanning;
    private final ProjectTypeGuard projectType;
    private final ProjectApps projectApps;
    private final TransactionTemplate transaction;

    public AutomaticTransitions(ScmSettingsService settings, UserRepository userRepository,
                                TaskRepository taskRepository, StoryRepository storyRepository, TaskService tasks,
                                KanbanMoves kanbanMoves, StoryPlanningService storyPlanning,
                                ProjectTypeGuard projectType, ProjectApps projectApps,
                                PlatformTransactionManager transactions) {
        this.settings = settings;
        this.userRepository = userRepository;
        this.taskRepository = taskRepository;
        this.storyRepository = storyRepository;
        this.tasks = tasks;
        this.kanbanMoves = kanbanMoves;
        this.storyPlanning = storyPlanning;
        this.projectType = projectType;
        this.projectApps = projectApps;
        this.transaction = new TransactionTemplate(transactions);
    }

    /** Applies the triggers whose rule is on; never throws, a refused or failed move is logged and skipped. */
    public void apply(List<ForgeTrigger> triggers) {
        triggers.stream().sorted(TASKS_FIRST).forEach(this::apply);
    }

    private void apply(ForgeTrigger trigger) {
        try {
            if (!projectApps.isActive(trigger.projectId(), ForgeAutomationApp.ID)) {
                return;
            }
            Runnable move = move(trigger, settings.rulesFor(trigger.projectId()));
            if (move == null) {
                return;
            }
            User author = userRepository.findById(trigger.actorId()).filter(User::isEnabled).orElse(null);
            if (author == null) {
                return;
            }
            RunAs.call(KanopPrincipal.external(author), () -> StateChangeCause.during(trigger.cause(),
                    () -> transaction.execute(status -> {
                        // Again in the move's transaction: an app disabled while the delivery was processed moves
                        // nothing more.
                        if (projectApps.isActive(trigger.projectId(), ForgeAutomationApp.ID)) {
                            move.run();
                        }
                        return null;
                    })));
        } catch (ApiRuntimeException exception) {
            skipped(trigger, exception.getCode().name());
        } catch (AccessDeniedException exception) {
            skipped(trigger, "FORBIDDEN");
        } catch (RuntimeException exception) {
            log.warn("Automatic transition {} of {} failed: {}", trigger.cause().kind(), item(trigger),
                    exception.getClass().getSimpleName());
        }
    }

    // The move of the trigger when its rule is on and the item is not already there, else null.
    private Runnable move(ForgeTrigger trigger, ScmRulesDto rules) {
        Long projectId = trigger.projectId();
        return switch (trigger.cause().kind()) {
            case FORGE_BRANCH_CREATED -> trigger.storyId() != null && rules.startStoryOnBranch()
                    ? () -> startStory(projectId, trigger.storyId()) : null;
            case FORGE_REVIEW_MERGED -> trigger.taskId() != null
                    ? (rules.closeTasksOnMerge() ? () -> closeTask(projectId, trigger.taskId()) : null)
                    : (rules.closeStoryOnMerge() ? () -> completeStory(projectId, trigger.storyId()) : null);
            case FORGE_CLOSING_COMMIT -> trigger.taskId() != null && rules.closeTaskOnClosingCommit()
                    ? () -> closeTask(projectId, trigger.taskId()) : null;
            default -> null;
        };
    }

    private void closeTask(Long projectId, Long taskId) {
        boolean open = taskRepository.findByIdAndProjectId(taskId, projectId)
                .filter(task -> task.getState() != TaskState.DONE).isPresent();
        if (open) {
            tasks.setState(projectId, taskId, TaskState.DONE, null);
        }
    }

    // A Scrum story has no move to in progress of its own: it starts with its sprint.
    private void startStory(Long projectId, Long storyId) {
        Story story = storyRepository.findByIdAndProjectId(storyId, projectId).orElse(null);
        if (story != null && projectType.isKanban(projectId)
                && KanbanService.categoryOf(story.getState()) == ColumnCategory.TODO) {
            kanbanMoves.toFirstColumn(projectId, storyId, ColumnCategory.IN_PROGRESS);
        }
    }

    private void completeStory(Long projectId, Long storyId) {
        Story story = storyRepository.findByIdAndProjectId(storyId, projectId).orElse(null);
        if (story == null || story.getState() == StoryState.DONE) {
            return;
        }
        if (projectType.isKanban(projectId)) {
            kanbanMoves.toFirstColumn(projectId, storyId, ColumnCategory.DONE);
        } else {
            storyPlanning.completeWhenTasksDone(projectId, storyId);
        }
    }

    private static void skipped(ForgeTrigger trigger, String reason) {
        log.info("Automatic transition {} of {} skipped: {}", trigger.cause().kind(), item(trigger), reason);
    }

    private static String item(ForgeTrigger trigger) {
        return trigger.taskId() != null ? "task " + trigger.taskId() : "story " + trigger.storyId();
    }
}
