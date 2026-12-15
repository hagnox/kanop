// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Map;
import org.tbounsiar.kanop.api.dto.PokerVoteDto;

/**
 * A vote rendered for any reader: {@code shared} holds no card of a round still voting; {@code currentCards}
 * (voter id to card, current round) only ever gives a reader their own card.
 */
public record PokerVoteView(PokerVoteDto shared, Map<Long, String> currentCards) {

    public PokerVoteView {
        currentCards = Map.copyOf(currentCards);
    }

    public PokerVoteDto forUser(Long userId) {
        return userId == null ? shared : shared.withMyCard(currentCards.get(userId));
    }
}
