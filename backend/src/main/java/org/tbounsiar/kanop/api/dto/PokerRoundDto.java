// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.PokerRoundState;

/** votes: who played in this round, in the order they first played; the cards show once it is revealed. */
public record PokerRoundDto(int number, PokerRoundState state, Instant revealedAt, List<PokerCardDto> votes) {
}
