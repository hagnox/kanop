// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record SprintGenerateRequest(@Min(1) @Max(60) Integer durationDays) {
}
