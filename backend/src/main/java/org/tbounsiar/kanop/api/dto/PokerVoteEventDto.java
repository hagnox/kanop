// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.PokerRoundState;
import org.tbounsiar.kanop.api.model.PokerVoteState;

/**
 * The item of a pokerVote event: where the vote stands, no card and no voter. The reader fetches the vote
 * ({@code GET /poker-votes/{voteId}}) to see it with their own card.
 */
public record PokerVoteEventDto(Long voteId, Long storyId, PokerVoteState state, int roundNumber,
                                PokerRoundState roundState) {
}
