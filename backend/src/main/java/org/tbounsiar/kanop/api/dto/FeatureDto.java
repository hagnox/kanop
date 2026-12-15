// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.FeatureState;
import org.tbounsiar.kanop.api.model.FeatureType;

public record FeatureDto(
        Long id,
        int uid,
        String name,
        String description,
        String notes,
        String color,
        Integer businessValue,
        FeatureType type,
        int rank,
        Long releaseId,
        FeatureState state,
        long storyCount,
        long doneStoryCount,
        BigDecimal totalEffort,
        Instant createdAt,
        Instant doneAt,
        List<String> tags,
        long attachmentCount) {
}
