// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SprintReportDayDto(LocalDate date, BigDecimal remaining, BigDecimal ideal, BigDecimal spent,
                                 Integer tasks, Integer doneTasks, Integer stories, Integer doneStories,
                                 BigDecimal points, BigDecimal donePoints) {
}
