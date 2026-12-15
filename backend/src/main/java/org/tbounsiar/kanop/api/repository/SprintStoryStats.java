// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.math.BigDecimal;

public record SprintStoryStats(Long sprintId, Long count, Long doneCount, BigDecimal plannedEffort) {
}
