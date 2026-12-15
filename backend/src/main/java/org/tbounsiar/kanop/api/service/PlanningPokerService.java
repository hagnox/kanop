// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.PokerVoteDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.PokerCard;
import org.tbounsiar.kanop.api.model.PokerRound;
import org.tbounsiar.kanop.api.model.PokerRoundState;
import org.tbounsiar.kanop.api.model.PokerVote;
import org.tbounsiar.kanop.api.model.PokerVoteState;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.repository.PokerVoteRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;

/**
 * Planning poker votes (app {@link PlanningPokerApp}). The Product Owner or Scrum Master opens a vote on an
 * accepted or estimated story, reveals the round, starts another round or closes the vote, with or without
 * setting the estimate (through {@link StoryService#estimate}, the free estimate rule). The Scrum Master and
 * the developers play cards. Only the Scrum Team reads votes, stakeholders do not. A card of a round still
 * voting is readable by its voter only. Every write needs the app active; while it is not, reads see no vote
 * (the votes are kept).
 */
@Service
@RequiredArgsConstructor
public class PlanningPokerService {

    private static final List<StoryState> VOTABLE = List.of(StoryState.ACCEPTED, StoryState.ESTIMATED);
    /** Rounds of one vote: a vote is a discussion, not a loop. */
    static final int MAX_ROUNDS = 20;
    /** Votes kept per story, the open one included: opening another drops the oldest closed ones. */
    static final int MAX_VOTES_PER_STORY = 20;

    private final PokerVoteRepository voteRepository;
    private final StoryRepository storyRepository;
    private final UserRepository userRepository;
    private final PlanningSupport planning;
    private final ProjectApps projectApps;
    private final PokerVoteAssembler assembler;
    private final StoryService stories;
    private final ProjectMemberships memberships;

    /** The open votes of the project, or every vote of one story (newest first) when storyId is given. */
    @PreAuthorize("@security.visible(#projectId) and @security.inScrumTeam(#projectId)")
    @Transactional(readOnly = true)
    public List<PokerVoteDto> list(Long projectId, Long storyId) {
        if (!projectApps.isActive(projectId, PlanningPokerApp.ID)) {
            return List.of();
        }
        List<PokerVote> votes = voteRepository.withCards(storyId == null
                ? voteRepository.findByProjectIdAndStateOrderById(projectId, PokerVoteState.OPEN)
                : voteRepository.findByProjectIdAndStoryIdOrderByIdDesc(projectId, storyId,
                Limit.of(MAX_VOTES_PER_STORY)));
        Long reader = CurrentUser.id();
        return assembler.views(votes).stream().map(view -> view.forUser(reader)).toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.inScrumTeam(#projectId)")
    @Transactional(readOnly = true)
    public PokerVoteDto get(Long projectId, Long voteId) {
        if (!projectApps.isActive(projectId, PlanningPokerApp.ID)) {
            throw notFound();
        }
        return dto(find(projectId, voteId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public PokerVoteDto open(Long projectId, Long storyId) {
        Project project = activeProject(projectId);
        Story story = storyRepository.findByIdAndProjectId(storyId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
        if (!VOTABLE.contains(story.getState())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE,
                    "A vote is opened on an accepted or estimated story");
        }
        if (voteRepository.existsByStoryIdAndState(storyId, PokerVoteState.OPEN)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.POKER_VOTE_ALREADY_OPEN,
                    "This story already has an open vote");
        }
        List<PokerVote> closed = voteRepository.findByStoryIdAndStateOrderByIdDesc(storyId, PokerVoteState.CLOSED);
        if (closed.size() >= MAX_VOTES_PER_STORY) {
            voteRepository.deleteAll(closed.subList(MAX_VOTES_PER_STORY - 1, closed.size()));
            voteRepository.flush();
        }
        PokerVote vote = new PokerVote();
        vote.setProject(project);
        vote.setStory(story);
        vote.setOpenStoryId(storyId);
        vote.setOpenedBy(userRepository.getReferenceById(CurrentUser.id()));
        addRound(vote);
        voteRepository.save(vote);
        return saved(vote);
    }

    /** Plays or changes the caller's card while the round is voting. */
    @PreAuthorize("@security.visible(#projectId) and @security.teamWritable(#projectId)")
    @Transactional
    public PokerVoteDto play(Long projectId, Long voteId, String card) {
        activeProject(projectId);
        PokerVote vote = find(projectId, voteId);
        PokerRound round = requireVoting(vote);
        requireVotableStory(vote);
        Long voterId = CurrentUser.id();
        if (!isVoter(projectId, voterId)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "Only the Scrum Master and the developers of the project vote");
        }
        if (!PokerDeck.cards(vote.getProject().getPlanningPoker()).contains(card)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The card is not in the deck of the project's scale");
        }
        PokerCard played = round.getCards().stream().filter(existing -> existing.getVoter().getId().equals(voterId))
                .findFirst().orElseGet(() -> {
                    PokerCard created = new PokerCard();
                    created.setRound(round);
                    created.setVoter(userRepository.getReferenceById(voterId));
                    round.getCards().add(created);
                    return created;
                });
        played.setCard(card);
        return saved(vote);
    }

    /** Shows every card of the current round; allowed at any time, whoever voted. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public PokerVoteDto reveal(Long projectId, Long voteId) {
        activeProject(projectId);
        PokerVote vote = find(projectId, voteId);
        PokerRound round = requireVoting(vote);
        requireVotableStory(vote);
        // A member who lost the voting role during the round (or left) no longer counts: their card is dropped.
        round.getCards().removeIf(card -> !isVoter(projectId, card.getVoter().getId()));
        round.setState(PokerRoundState.REVEALED);
        round.setRevealedAt(Instant.now());
        return saved(vote);
    }

    /** After a reveal: a new round, every card to play again; the earlier rounds are kept as they are. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public PokerVoteDto newRound(Long projectId, Long voteId) {
        activeProject(projectId);
        PokerVote vote = find(projectId, voteId);
        requireRevealed(vote);
        requireVotableStory(vote);
        if (vote.getRounds().size() >= MAX_ROUNDS) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.POKER_LIMIT_REACHED,
                    "A vote has at most " + MAX_ROUNDS + " rounds: set the estimate or close it");
        }
        addRound(vote);
        return saved(vote);
    }

    /** After a reveal: sets the agreed value as the story's estimate and closes the vote. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public PokerVoteDto estimate(Long projectId, Long voteId, BigDecimal effort) {
        if (effort == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The agreed value is required; close the vote to end it without an estimate");
        }
        activeProject(projectId);
        PokerVote vote = find(projectId, voteId);
        requireRevealed(vote);
        stories.estimate(projectId, vote.getStory().getId(), effort);
        vote.setEstimate(effort);
        close(vote);
        return saved(vote);
    }

    /** Ends an open vote without changing the story. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public PokerVoteDto close(Long projectId, Long voteId) {
        activeProject(projectId);
        PokerVote vote = find(projectId, voteId);
        requireOpen(vote);
        close(vote);
        return saved(vote);
    }

    private Project activeProject(Long projectId) {
        Project project = planning.lockProject(projectId);
        projectApps.requireActive(projectId, PlanningPokerApp.ID);
        return project;
    }

    private PokerVote find(Long projectId, Long voteId) {
        PokerVote vote = voteRepository.findByIdAndProjectId(voteId, projectId)
                .orElseThrow(PlanningPokerService::notFound);
        voteRepository.withCards(List.of(vote));
        return vote;
    }

    private static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.POKER_VOTE_NOT_FOUND);
    }

    private static void requireOpen(PokerVote vote) {
        if (vote.getState() != PokerVoteState.OPEN) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_POKER_STATE, "The vote is closed");
        }
    }

    private static PokerRound requireVoting(PokerVote vote) {
        requireOpen(vote);
        PokerRound round = vote.currentRound();
        if (round.getState() != PokerRoundState.VOTING) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_POKER_STATE,
                    "The round is revealed: start a new round to vote again");
        }
        return round;
    }

    private static void requireRevealed(PokerVote vote) {
        requireOpen(vote);
        if (vote.currentRound().getState() != PokerRoundState.REVEALED) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_POKER_STATE,
                    "The round is still voting: reveal it first");
        }
    }

    // Members with the Scrum Master or developer role in the project (the team owner holds Scrum Master); an
    // administrator outside the project does not vote.
    private boolean isVoter(Long projectId, Long userId) {
        return memberships.of(projectId, userId).roles().stream().anyMatch(PokerVoteAssembler.VOTER_ROLES::contains);
    }

    // The story may have been planned, started or sent back since the vote opened: only closing still works.
    private static void requireVotableStory(PokerVote vote) {
        if (!VOTABLE.contains(vote.getStory().getState())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE,
                    "The story is no longer accepted or estimated: close the vote");
        }
    }

    private static void addRound(PokerVote vote) {
        PokerRound round = new PokerRound();
        round.setVote(vote);
        round.setNumber(vote.getRounds().size() + 1);
        vote.getRounds().add(round);
    }

    private void close(PokerVote vote) {
        vote.setState(PokerVoteState.CLOSED);
        vote.setOpenStoryId(null);
        vote.setClosedAt(Instant.now());
        vote.setClosedBy(userRepository.getReferenceById(CurrentUser.id()));
    }

    // Flushed first so that the timestamps of the answer are the stored ones.
    private PokerVoteDto saved(PokerVote vote) {
        voteRepository.flush();
        return dto(vote);
    }

    private PokerVoteDto dto(PokerVote vote) {
        return assembler.view(vote).forUser(CurrentUser.id());
    }
}
