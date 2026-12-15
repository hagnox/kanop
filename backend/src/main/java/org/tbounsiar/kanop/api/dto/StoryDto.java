// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.StoryTestState;
import org.tbounsiar.kanop.api.model.StoryType;

public record StoryDto(
        Long id,
        int uid,
        String ref,
        String name,
        String description,
        String notes,
        StoryType type,
        StoryState state,
        int rank,
        BigDecimal effort,
        int businessValue,
        String origin,
        String affectVersion,
        UserSummaryDto creator,
        Long featureId,
        Long sprintId,
        Long dependsOnId,
        StoryTestState testState,
        long acceptanceTestCount,
        long acceptanceTestFailedCount,
        long acceptanceTestToCheckCount,
        long taskCount,
        long doneTaskCount,
        long commentCount,
        long docCount,
        long attachmentCount,
        BigDecimal remainingTime,
        Instant suggestedAt,
        Instant acceptedAt,
        Instant estimatedAt,
        Instant plannedAt,
        Instant inProgressAt,
        Instant doneAt,
        List<String> tags,
        Long kanbanColumnId,
        Long templateId,
        String color,
        List<Long> actorIds) {
}
