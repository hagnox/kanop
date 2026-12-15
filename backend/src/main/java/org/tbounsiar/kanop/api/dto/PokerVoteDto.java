// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.PokerRoundState;
import org.tbounsiar.kanop.api.model.PokerVoteState;

/**
 * A planning poker vote as one reader sees it. cards: the deck of the project's scale. voters: the members who
 * may vote now (Scrum Master and developers). round / roundState: the current round. myCard: the reader's own
 * card in the current round, the only card readable before the reveal. estimate: the value set when the vote
 * was closed with an estimate.
 */
public record PokerVoteDto(Long id, Long projectId, Long storyId, int storyUid, String storyName,
                           PokerVoteState state, PlanningPokerType scale, List<String> cards,
                           List<UserSummaryDto> voters, int round, PokerRoundState roundState,
                           List<PokerRoundDto> rounds, String myCard, BigDecimal estimate,
                           UserSummaryDto openedBy, Instant openedAt, UserSummaryDto closedBy, Instant closedAt,
                           Instant updatedAt) {

    public PokerVoteDto withMyCard(String card) {
        return new PokerVoteDto(id, projectId, storyId, storyUid, storyName, state, scale, cards, voters, round,
                roundState, rounds, card, estimate, openedBy, openedAt, closedBy, closedAt, updatedAt);
    }
}
