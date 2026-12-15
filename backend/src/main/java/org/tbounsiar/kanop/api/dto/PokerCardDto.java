// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/**
 * A card played in a round. card: null until the round is revealed, whoever reads it. votedAt: when the voter
 * first played in this round; a change of card before the reveal shows nowhere.
 */
public record PokerCardDto(UserSummaryDto voter, String card, Instant votedAt) {
}
