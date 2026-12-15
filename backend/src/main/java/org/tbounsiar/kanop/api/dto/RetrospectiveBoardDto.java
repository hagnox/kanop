// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.RetrospectiveBoardState;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;

/**
 * A retrospective board as one reader sees it: the cards carry no author, only the reader's own flags
 * ({@code mine}, {@code voted}), and the vote counts.
 */
public record RetrospectiveBoardDto(Long id, Long sprintId, RetrospectiveTemplate template,
                                    RetrospectiveBoardState state, List<String> columns, int votesPerMember,
                                    int votesLeft, boolean canContribute, boolean canManage,
                                    UserSummaryDto openedBy, Instant openedAt, UserSummaryDto closedBy,
                                    Instant closedAt, List<RetrospectiveCardDto> cards) {
}
