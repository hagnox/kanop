// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.tbounsiar.kanop.api.model.TimeboxState;

public record ReleaseDto(
        Long id,
        String name,
        String vision,
        LocalDate startDate,
        LocalDate endDate,
        TimeboxState state,
        int orderNumber,
        String ref,
        Instant inProgressAt,
        Instant doneAt,
        long sprintCount,
        long openSprintCount,
        List<Long> featureIds,
        BigDecimal plannedEffort,
        BigDecimal doneEffort,
        long attachmentCount) {
}
