// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import java.math.BigDecimal;

// plannedVelocity: absent = the team velocity (average of its last closed sprints), required before the first.
public record AutoPlanRequest(
        @DecimalMin("0") @DecimalMax(value = "100000", inclusive = false) @Digits(integer = 5, fraction = 2)
        BigDecimal plannedVelocity) {
}
