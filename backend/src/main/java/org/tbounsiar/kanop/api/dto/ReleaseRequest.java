// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record ReleaseRequest(
        @NotBlank @Size(max = 100) String name,
        @Size(max = 5000) String vision,
        @NotNull LocalDate startDate,
        @NotNull LocalDate endDate) {
}
