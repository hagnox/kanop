// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.RetrospectiveActionDto;
import org.tbounsiar.kanop.api.dto.RetrospectiveBoardDto;
import org.tbounsiar.kanop.api.dto.RetrospectiveCardDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.model.RetrospectiveActionKind;
import org.tbounsiar.kanop.api.model.RetrospectiveBoard;
import org.tbounsiar.kanop.api.model.RetrospectiveBoardState;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;
import org.tbounsiar.kanop.api.model.RetrospectiveVote;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.RetrospectiveCardRepository;
import org.tbounsiar.kanop.api.repository.RetrospectiveVoteRepository;

/**
 * Loads a board once into a {@link Snapshot} that renders it for any reader: REST and MCP render it for the
 * caller, the event stream for each recipient. Card authors and voters stay inside the snapshot; a rendered
 * board only tells each reader about their own cards and votes.
 */
@Component
@RequiredArgsConstructor
public class RetrospectiveAssembler {

    public static final int VOTES_PER_MEMBER = 3;

    private final RetrospectiveCardRepository cardRepository;
    private final RetrospectiveVoteRepository voteRepository;

    /** The reader a board is rendered for: contributor = adds cards and votes, manager = opens, closes, acts. */
    public record Reader(Long userId, boolean contributor, boolean manager) {
    }

    public Snapshot snapshot(RetrospectiveBoard board) {
        Map<Long, Set<Long>> voters = new HashMap<>();
        for (RetrospectiveVote vote : voteRepository.findByBoard(board.getId())) {
            voters.computeIfAbsent(vote.getCard().getId(), id -> new HashSet<>()).add(vote.getUser().getId());
        }
        List<CardData> cards = cardRepository.findByBoard(board.getId()).stream()
                .map(card -> new CardData(card.getId(), card.getColumn(), card.getText(), card.getEditedAt() != null,
                        card.getAuthor() == null ? null : card.getAuthor().getId(),
                        Set.copyOf(voters.getOrDefault(card.getId(), Set.of())), action(card)))
                .toList();
        return new Snapshot(board.getId(), board.getProject().getId(), board.getSprint().getId(),
                board.getTemplate(), board.getState(), summary(board.getOpenedBy()), board.getCreatedAt(),
                summary(board.getClosedBy()), board.getClosedAt(), cards);
    }

    private static RetrospectiveActionDto action(RetrospectiveCard card) {
        Task task = card.getTask();
        if (task != null) {
            return new RetrospectiveActionDto(RetrospectiveActionKind.TASK, task.getId(), task.getUid(),
                    task.getName(), task.getSprint() == null ? null : task.getSprint().getId());
        }
        Story story = card.getStory();
        if (story != null) {
            return new RetrospectiveActionDto(RetrospectiveActionKind.STORY, story.getId(), story.getUid(),
                    story.getName(), null);
        }
        return null;
    }

    private static UserSummaryDto summary(User user) {
        return user == null ? null : UserSummaryDto.of(user);
    }

    /** One card with the ids needed for the rights; never rendered as such. */
    public record CardData(Long id, String column, String text, boolean edited, Long authorId,
                           Set<Long> voters, RetrospectiveActionDto action) {

        public int votes() {
            return voters.size();
        }
    }

    /** A board loaded once, plain data only, safe to keep after its transaction. */
    public record Snapshot(Long id, Long projectId, Long sprintId, RetrospectiveTemplate template,
                           RetrospectiveBoardState state, UserSummaryDto openedBy, Instant openedAt,
                           UserSummaryDto closedBy, Instant closedAt, List<CardData> cards) {

        public RetrospectiveBoardDto render(Reader reader) {
            boolean open = state == RetrospectiveBoardState.OPEN;
            boolean contributor = open && reader.contributor();
            long used = cards.stream().filter(card -> card.voters().contains(reader.userId())).count();
            List<RetrospectiveCardDto> rendered = cards.stream().map(card -> {
                boolean mine = card.authorId() != null && card.authorId().equals(reader.userId());
                return new RetrospectiveCardDto(card.id(), card.column(), card.text(), card.votes(),
                        card.voters().contains(reader.userId()), mine, contributor && mine,
                        open && card.action() == null && ((contributor && mine) || reader.manager()), card.edited(),
                        card.action());
            }).toList();
            int left = contributor ? (int) Math.max(0, VOTES_PER_MEMBER - used) : 0;
            return new RetrospectiveBoardDto(id, sprintId, template, state, template.columns(), VOTES_PER_MEMBER,
                    left, contributor, open && reader.manager(), openedBy, openedAt, closedBy, closedAt, rendered);
        }
    }
}
