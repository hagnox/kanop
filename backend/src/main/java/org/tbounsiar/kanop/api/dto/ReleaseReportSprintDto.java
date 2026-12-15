// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import org.tbounsiar.kanop.api.model.TimeboxState;

public record ReleaseReportSprintDto(Long sprintId, int orderNumber, int number, String goal, TimeboxState state,
                                     LocalDate startDate, LocalDate endDate, BigDecimal capacity,
                                     BigDecimal velocity, BigDecimal scopePoints,
                                     BigDecimal donePointsCumulative) {
}
