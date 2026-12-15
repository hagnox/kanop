// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.tbounsiar.kanop.api.model.TimeboxState;

public record SprintReportDto(Long sprintId, TimeboxState state, LocalDate startDate, LocalDate endDate,
                              BigDecimal baseline, List<SprintReportDayDto> days) {
}
