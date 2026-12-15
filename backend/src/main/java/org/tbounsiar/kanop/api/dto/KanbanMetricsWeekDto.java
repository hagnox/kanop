// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record KanbanMetricsWeekDto(LocalDate weekStart, int throughput, BigDecimal cycleTimeMedian,
                                   BigDecimal cycleTimeP85) {
}
