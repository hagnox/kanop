// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import org.tbounsiar.kanop.api.model.TimeboxState;

public record SprintDto(
        Long id,
        Long releaseId,
        int orderNumber,
        /** Same value as {@code number}, kept for existing clients. */
        int index,
        int number,
        String ref,
        String goal,
        LocalDate startDate,
        LocalDate endDate,
        TimeboxState state,
        BigDecimal velocity,
        BigDecimal capacity,
        BigDecimal plannedEffort,
        BigDecimal initialRemainingTime,
        BigDecimal remainingTime,
        String deliveredVersion,
        String retrospective,
        String doneDefinition,
        long storyCount,
        long doneStoryCount,
        Instant inProgressAt,
        Instant doneAt,
        long attachmentCount) {
}
