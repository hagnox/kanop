// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** A finished story: first time in progress (null when it went straight to done), done time, cycle time in days. */
public record KanbanMetricsStoryDto(Long storyId, int uid, String name, Instant inProgressAt, Instant doneAt,
                                    BigDecimal cycleTime) {
}
