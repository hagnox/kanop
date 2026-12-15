// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.math.BigDecimal;

public record SprintTaskStats(Long sprintId, BigDecimal remainingTime) {
}
