// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.RetrospectiveBoardState;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;

public record RetrospectiveSummaryDto(Long id, Long sprintId, RetrospectiveTemplate template,
                                      RetrospectiveBoardState state, long cardCount, Instant openedAt,
                                      Instant closedAt) {
}
