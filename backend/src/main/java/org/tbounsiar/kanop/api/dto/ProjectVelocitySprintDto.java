// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ProjectVelocitySprintDto(Long sprintId, int number, Long releaseId, String releaseName, String goal,
                                       LocalDate startDate, LocalDate endDate, BigDecimal capacity,
                                       BigDecimal velocity) {
}
