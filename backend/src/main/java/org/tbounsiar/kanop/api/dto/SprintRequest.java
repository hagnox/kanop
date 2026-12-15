// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record SprintRequest(
        @Size(max = 3000) String goal,
        @NotNull LocalDate startDate,
        @NotNull LocalDate endDate,
        @Size(max = 100) String deliveredVersion,
        @Size(max = 10000) String retrospective,
        @Size(max = 5000) String doneDefinition) {
}
