// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import java.math.BigDecimal;

public record EstimateRequest(
        @DecimalMin("0") @DecimalMax(value = "1000", inclusive = false) @Digits(integer = 3, fraction = 2)
        BigDecimal effort) {
}
