// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import org.tbounsiar.kanop.api.model.TimeboxState;

/** donePoints: the velocity of a closed sprint, the points of the stories done so far in the current one. */
public record PortfolioSprintPointsDto(Long sprintId, int number, String releaseName, TimeboxState state,
                                       LocalDate startDate, LocalDate endDate, BigDecimal donePoints) {
}
