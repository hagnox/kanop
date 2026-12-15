// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record TaskEstimationRequest(@NotNull @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal estimation) {
}
