// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.OpenRetrospectiveRequest;
import org.tbounsiar.kanop.api.dto.RetrospectiveActionRequest;
import org.tbounsiar.kanop.api.dto.RetrospectiveBoardDto;
import org.tbounsiar.kanop.api.dto.RetrospectiveCardRequest;
import org.tbounsiar.kanop.api.dto.RetrospectiveSummaryDto;
import org.tbounsiar.kanop.api.dto.SprintRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.RetrospectiveActionKind;
import org.tbounsiar.kanop.api.model.RetrospectiveBoard;
import org.tbounsiar.kanop.api.model.RetrospectiveBoardState;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;
import org.tbounsiar.kanop.api.model.RetrospectiveVote;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveBoardRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveCardRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveVoteRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/**
 * Retrospective boards (retrospective app). Every call, reads included, needs the app active: a board of a
 * project whose app is off is kept and hidden. Readers are the project members (stakeholders
 * read only); the PO or SM opens, closes and turns cards into actions. Card authors and voters are never
 * returned: see {@link RetrospectiveAssembler}.
 */
@Service
@RequiredArgsConstructor
public class RetrospectiveService {

    private static final int NAME_LENGTH = 100;
    // Bounds of what one board can hold: a board is read and rendered whole at each change.
    static final int MAX_CARDS_PER_BOARD = 200;
    static final int MAX_CARDS_PER_AUTHOR = 30;

    private final RetrospectiveBoardRepository boardRepository;
    private final RetrospectiveCardRepository cardRepository;
    private final RetrospectiveVoteRepository voteRepository;
    private final RetrospectiveAssembler assembler;
    private final RetrospectiveSummary summary;
    private final ProjectApps apps;
    private final ProjectSecurity security;
    private final ProjectTypeGuard projectType;
    private final PlanningSupport planning;
    private final ProjectRepository projectRepository;
    private final SprintRepository sprintRepository;
    private final TaskRepository taskRepository;
    private final StoryRepository storyRepository;
    private final UserRepository userRepository;
    private final SprintService sprintService;
    private final TaskService taskService;
    private final StoryService storyService;
    private final Clock clock;

    @PreAuthorize("@security.visible(#projectId) and @security.isMember(#projectId)")
    @Transactional(readOnly = true)
    public List<RetrospectiveSummaryDto> list(Long projectId, Long sprintId) {
        requireApp(projectId);
        Map<Long, Long> counts = cardRepository.countByBoard(projectId).stream()
                .collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));
        return boardRepository.findByProject(projectId).stream()
                .filter(board -> sprintId == null || board.getSprint().getId().equals(sprintId))
                .map(board -> new RetrospectiveSummaryDto(board.getId(), board.getSprint().getId(),
                        board.getTemplate(), board.getState(), counts.getOrDefault(board.getId(), 0L),
                        board.getCreatedAt(), board.getClosedAt()))
                .toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.isMember(#projectId)")
    @Transactional(readOnly = true)
    public RetrospectiveBoardDto get(Long projectId, Long id) {
        requireApp(projectId);
        return render(projectId, find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto open(Long projectId, OpenRetrospectiveRequest request) {
        requireApp(projectId);
        projectType.requireScrum(projectId);
        planning.lockProject(projectId);
        Sprint sprint = planning.findSprint(projectId, request.sprintId());
        // A waiting sprint can still be deleted, and its board with it.
        if (sprint.getState() == TimeboxState.WAIT) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_SPRINT_STATE,
                    "A retrospective board opens on a sprint in progress or done");
        }
        if (boardRepository.existsBySprintId(sprint.getId())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_EXISTS,
                    "This sprint already has a retrospective board");
        }
        RetrospectiveBoard board = new RetrospectiveBoard();
        board.setProject(projectRepository.getReferenceById(projectId));
        board.setSprint(sprint);
        board.setTemplate(request.template() == null ? RetrospectiveTemplate.KEEP_IMPROVE_IDEAS : request.template());
        board.setOpenedBy(currentUser());
        boardRepository.save(board);
        return render(projectId, board);
    }

    /** Closes the board and adds its summary (top cards per column, actions) to the sprint retrospective. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto close(Long projectId, Long id) {
        RetrospectiveBoard board = openForManager(projectId, id);
        User closer = currentUser();
        board.setState(RetrospectiveBoardState.CLOSED);
        board.setClosedBy(closer);
        board.setClosedAt(Instant.now(clock));
        Sprint sprint = board.getSprint();
        String text = summary.append(sprint.getRetrospective(), assembler.snapshot(board),
                board.getProject().getPkey(), closer.getLanguage());
        sprintService.update(projectId, sprint.getId(), new SprintRequest(sprint.getGoal(), sprint.getStartDate(),
                sprint.getEndDate(), sprint.getDeliveredVersion(), text, sprint.getDoneDefinition()));
        return render(projectId, board);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto addCard(Long projectId, Long id, RetrospectiveCardRequest request) {
        RetrospectiveBoard board = openForWrite(projectId, id);
        requireRoom(board);
        RetrospectiveCard card = new RetrospectiveCard();
        card.setBoard(board);
        card.setProject(board.getProject());
        card.setAuthor(currentUser());
        card.setColumn(column(board, request.column()));
        card.setText(text(request));
        cardRepository.save(card);
        return render(projectId, board);
    }

    /** The author only, while they may write. */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto updateCard(Long projectId, Long id, Long cardId, RetrospectiveCardRequest request) {
        RetrospectiveBoard board = openForWrite(projectId, id);
        RetrospectiveCard card = card(board, cardId);
        if (!isAuthor(card)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        String column = column(board, request.column());
        String text = text(request);
        if (!column.equals(card.getColumn()) || !text.equals(card.getText())) {
            card.setColumn(column);
            card.setText(text);
            card.setEditedAt(Instant.now(clock));
        }
        return render(projectId, board);
    }

    /** The author, or the PO / SM moderating. The card's votes go with it. */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto deleteCard(Long projectId, Long id, Long cardId) {
        RetrospectiveBoard board = openForWrite(projectId, id);
        RetrospectiveCard card = card(board, cardId);
        if (!isAuthor(card) && !security.poOrSmWritable(projectId)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        if (card.getTask() != null || card.getStory() != null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_ACTION_EXISTS,
                    "This card is an action: it stays on the board");
        }
        voteRepository.deleteAll(voteRepository.findByCardId(card.getId()));
        cardRepository.delete(card);
        return render(projectId, board);
    }

    /** One vote per card, {@value RetrospectiveAssembler#VOTES_PER_MEMBER} per member and board. Idempotent. */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto vote(Long projectId, Long id, Long cardId) {
        RetrospectiveBoard board = openForWrite(projectId, id);
        RetrospectiveCard card = card(board, cardId);
        Long userId = CurrentUser.id();
        if (!voteRepository.existsByCardIdAndUserId(card.getId(), userId)) {
            if (voteRepository.countByBoardIdAndUserId(board.getId(), userId)
                    >= RetrospectiveAssembler.VOTES_PER_MEMBER) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_NO_VOTES_LEFT,
                        "Each member has " + RetrospectiveAssembler.VOTES_PER_MEMBER + " votes per board");
            }
            RetrospectiveVote vote = new RetrospectiveVote();
            vote.setBoard(board);
            vote.setCard(card);
            vote.setUser(userRepository.getReferenceById(userId));
            voteRepository.save(vote);
        }
        return render(projectId, board);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto unvote(Long projectId, Long id, Long cardId) {
        RetrospectiveBoard board = openForWrite(projectId, id);
        RetrospectiveCard card = card(board, cardId);
        voteRepository.deleteAll(voteRepository.findByCardAndUser(card.getId(), CurrentUser.id()));
        return render(projectId, board);
    }

    /**
     * Turns a card into a task of the sprint after the board's sprint (URGENT or RECURRENT) or a story in the
     * sandbox, through the task and story services and their own rules, and links it to the card.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public RetrospectiveBoardDto createAction(Long projectId, Long id, Long cardId,
                                              RetrospectiveActionRequest request) {
        RetrospectiveBoard board = openForManager(projectId, id);
        RetrospectiveCard card = card(board, cardId);
        if (card.getTask() != null || card.getStory() != null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_ACTION_EXISTS,
                    "This card is already an action");
        }
        String name = request.name() == null ? "" : nameOf(request.name());
        if (name.isBlank()) {
            name = nameOf(card.getText());
        }
        if (request.kind() == RetrospectiveActionKind.TASK) {
            TaskType type = request.taskType() == null ? TaskType.URGENT : request.taskType();
            Sprint next = nextSprint(projectId, board.getSprint());
            TaskDto task = taskService.createForSprint(projectId, next.getId(),
                    new TaskRequest(name, card.getText(), null, null, null, type, List.of()));
            card.setTask(taskRepository.getReferenceById(task.id()));
        } else {
            StoryDto story = storyService.create(projectId, new StoryRequest(name, card.getText(), null,
                    StoryType.USER_STORY, null, null, null, null, null, List.of(), null, null, null));
            card.setStory(storyRepository.getReferenceById(story.id()));
        }
        cardRepository.flush();
        return render(projectId, board);
    }

    private Sprint nextSprint(Long projectId, Sprint sprint) {
        List<Sprint> sprints = sprintRepository.findByProject(projectId);
        int index = sprints.stream().map(Sprint::getId).toList().indexOf(sprint.getId());
        if (index < 0 || index + 1 >= sprints.size()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.NO_NEXT_SPRINT,
                    "Create the next sprint first: the task goes into the sprint after this one");
        }
        Sprint next = sprints.get(index + 1);
        if (next.getState() == TimeboxState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_DONE,
                    "The next sprint is done: the task needs an open sprint after this one");
        }
        return next;
    }

    private RetrospectiveBoardDto render(Long projectId, RetrospectiveBoard board) {
        cardRepository.flush();
        return assembler.snapshot(board).render(new RetrospectiveAssembler.Reader(CurrentUser.id(),
                security.projectWritable(projectId), security.poOrSmWritable(projectId)));
    }

    // The PO / SM paths reach the sprint, task and story services, which lock the project: lock it first, in the
    // order every other writer uses (project, then board).
    private RetrospectiveBoard openForManager(Long projectId, Long id) {
        requireApp(projectId);
        planning.lockProject(projectId);
        return openForWrite(projectId, id);
    }

    private void requireRoom(RetrospectiveBoard board) {
        if (cardRepository.countByBoardId(board.getId()) >= MAX_CARDS_PER_BOARD) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_CARD_LIMIT,
                    "A board holds at most " + MAX_CARDS_PER_BOARD + " cards");
        }
        if (cardRepository.countByBoardIdAndAuthorId(board.getId(), CurrentUser.id()) >= MAX_CARDS_PER_AUTHOR) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_CARD_LIMIT,
                    "Each member writes at most " + MAX_CARDS_PER_AUTHOR + " cards per board");
        }
    }

    private static String text(RetrospectiveCardRequest request) {
        return request.text().replace("\r\n", "\n").replace('\r', '\n').strip();
    }

    private RetrospectiveBoard openForWrite(Long projectId, Long id) {
        requireApp(projectId);
        RetrospectiveBoard board = boardRepository.findForUpdate(id, projectId).orElseThrow(RetrospectiveService::notFound);
        if (board.getState() != RetrospectiveBoardState.OPEN) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.RETROSPECTIVE_CLOSED,
                    "This retrospective board is closed");
        }
        return board;
    }

    private RetrospectiveBoard find(Long projectId, Long id) {
        return boardRepository.findByIdAndProjectId(id, projectId).orElseThrow(RetrospectiveService::notFound);
    }

    private RetrospectiveCard card(RetrospectiveBoard board, Long cardId) {
        return cardRepository.findByIdAndBoardId(cardId, board.getId())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RETROSPECTIVE_CARD_NOT_FOUND));
    }

    private void requireApp(Long projectId) {
        apps.requireActive(projectId, RetrospectiveApp.ID);
    }

    private static String column(RetrospectiveBoard board, String column) {
        String key = column.strip();
        if (!board.getTemplate().columns().contains(key)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "column must be one of " + String.join(", ", board.getTemplate().columns()));
        }
        return key;
    }

    private static boolean isAuthor(RetrospectiveCard card) {
        return card.getAuthor() != null && card.getAuthor().getId().equals(CurrentUser.id());
    }

    private User currentUser() {
        return userRepository.findById(CurrentUser.id())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
    }

    private static String nameOf(String text) {
        return RetrospectiveSummary.oneLine(text, NAME_LENGTH);
    }

    private static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RETROSPECTIVE_NOT_FOUND);
    }
}
