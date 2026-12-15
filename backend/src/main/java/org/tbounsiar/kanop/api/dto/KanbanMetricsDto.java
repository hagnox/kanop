// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Throughput and cycle time (in days) of the stories finished between two dates, overall and per week. */
public record KanbanMetricsDto(LocalDate from, LocalDate to, int throughput, BigDecimal cycleTimeMedian,
                               BigDecimal cycleTimeP85, List<KanbanMetricsWeekDto> weeks,
                               List<KanbanMetricsStoryDto> stories) {
}
