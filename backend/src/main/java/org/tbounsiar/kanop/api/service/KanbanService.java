// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.tbounsiar.kanop.api.model.StoryState.ACCEPTED;
import static org.tbounsiar.kanop.api.model.StoryState.DONE;
import static org.tbounsiar.kanop.api.model.StoryState.ESTIMATED;
import static org.tbounsiar.kanop.api.model.StoryState.IN_PROGRESS;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.KanbanMoveRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.event.ItemChange;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.AcceptanceTestState;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ColumnCategory;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.repository.AcceptanceTestRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

/**
 * Kanban board: the accepted stories that are not in a sprint flow through the project's Kanban
 * columns; the column category sets the story state (to do, in progress, done).
 */
@Service
@RequiredArgsConstructor
public class KanbanService {

    static final List<StoryState> KANBAN_STATES = List.of(ACCEPTED, ESTIMATED, IN_PROGRESS, DONE);

    /** Whether the Kanban board shows the story: out of any sprint, in one of the board states. */
    static boolean onBoard(Story story) {
        return story.getSprint() == null && KANBAN_STATES.contains(story.getState());
    }

    private final ProjectTypeGuard projectType;
    private final StoryRepository storyRepository;
    private final AcceptanceTestRepository acceptanceTestRepository;
    private final BoardColumnService columns;
    private final PlanningSupport planning;
    private final StoryTransitions transitions;
    private final StoryAssembler assembler;
    private final DomainEvents events;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<StoryDto> stories(Long projectId) {
        projectType.requireKanban(projectId);
        return assembler.toDtos(storyRepository.findKanbanStories(projectId, KANBAN_STATES));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public StoryDto move(Long projectId, Long storyId, KanbanMoveRequest request) {
        projectType.requireKanban(projectId);
        planning.lockProject(projectId);
        Story story = storyRepository.findByIdAndProjectId(storyId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
        if (story.getSprint() != null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.STORY_IN_SPRINT);
        }
        if (!KANBAN_STATES.contains(story.getState())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
        }
        BoardColumn target = columns.resolve(projectId, BoardType.KANBAN, request.columnId());
        List<Story> board = storyRepository.findKanbanStories(projectId, KANBAN_STATES);
        List<Story> inTarget = new ArrayList<>(board.stream()
                .filter(other -> other != story && columnOf(projectId, other).getId().equals(target.getId()))
                .toList());
        boolean entering = !columnOf(projectId, story).getId().equals(target.getId());
        if (entering && target.getWipLimit() != null && inTarget.size() >= target.getWipLimit()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.WIP_LIMIT_REACHED);
        }
        boolean wasInBacklog = PlanningSupport.BACKLOG_STATES.contains(story.getState());
        enter(story, target.getCategory());
        story.setKanbanColumn(target);
        boolean inBacklog = PlanningSupport.BACKLOG_STATES.contains(story.getState());
        if (wasInBacklog && !inBacklog) {
            planning.compactBacklog(projectId);
        } else if (!wasInBacklog && inBacklog) {
            planning.placeInBacklog(story, 1);
        }
        int position = request.rank() == null ? inTarget.size() : Math.clamp(request.rank() - 1, 0, inTarget.size());
        inTarget.add(position, story);
        for (int index = 0; index < inTarget.size(); index++) {
            inTarget.get(index).setKanbanRank(index + 1);
        }
        StoryDto dto = assembler.toDto(story);
        events.item(CommentTargetType.STORY, ItemChange.UPDATED, projectId, story.getId(), dto);
        return dto;
    }

    private BoardColumn columnOf(Long projectId, Story story) {
        BoardColumn column = story.getKanbanColumn();
        ColumnCategory category = categoryOf(story.getState());
        return column != null && column.getCategory() == category ? column
                : columns.firstOf(projectId, BoardType.KANBAN, category);
    }

    private void enter(Story story, ColumnCategory category) {
        switch (category) {
            case TODO -> {
                if (story.getState() == IN_PROGRESS || story.getState() == DONE) {
                    story.setInProgressAt(null);
                    story.setDoneAt(null);
                    transitions.change(story, story.getEffort() == null ? ACCEPTED : ESTIMATED);
                }
            }
            case IN_PROGRESS -> {
                if (story.getState() != IN_PROGRESS) {
                    story.setDoneAt(null);
                    if (story.getInProgressAt() == null) {
                        story.setInProgressAt(Instant.now());
                    }
                    transitions.change(story, IN_PROGRESS);
                }
            }
            case DONE -> {
                if (story.getState() != DONE) {
                    for (AcceptanceTest test : acceptanceTestRepository.findByStoryIdOrderByRank(story.getId())) {
                        test.setState(AcceptanceTestState.SUCCESS);
                    }
                    if (story.getInProgressAt() == null) {
                        story.setInProgressAt(Instant.now());
                    }
                    story.setDoneAt(Instant.now());
                    transitions.change(story, DONE);
                }
            }
        }
    }

    static ColumnCategory categoryOf(StoryState state) {
        return switch (state) {
            case IN_PROGRESS -> ColumnCategory.IN_PROGRESS;
            case DONE -> ColumnCategory.DONE;
            default -> ColumnCategory.TODO;
        };
    }
}
