// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.FeatureState;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.FeatureStats;

@Component
@RequiredArgsConstructor
public class FeatureAssembler {

    private final FeatureRepository featureRepository;
    private final AttachmentCounts attachmentCounts;

    public Map<Long, FeatureStats> stats(List<Feature> features) {
        if (features.isEmpty()) {
            return Map.of();
        }
        return featureRepository.findStats(features.stream().map(Feature::getId).toList()).stream()
                .collect(Collectors.toMap(FeatureStats::featureId, Function.identity()));
    }

    public List<FeatureDto> toDtos(List<Feature> features) {
        Map<Long, FeatureStats> stats = stats(features);
        Map<Long, Long> attachments = attachmentCounts.of(AttachmentTargetType.FEATURE,
                features.stream().map(Feature::getId).toList());
        return features.stream().map(feature -> toDto(feature, stats.get(feature.getId()),
                attachments.getOrDefault(feature.getId(), 0L))).toList();
    }

    private FeatureDto toDto(Feature feature, FeatureStats stats, long attachmentCount) {
        long storyCount = stats == null ? 0 : stats.storyCount();
        long doneCount = stats == null ? 0 : stats.doneCount();
        long startedCount = stats == null ? 0 : stats.startedCount();
        FeatureState state = feature.getDoneAt() != null ? FeatureState.DONE
                : startedCount > 0 ? FeatureState.IN_PROGRESS : FeatureState.TODO;
        BigDecimal totalEffort = stats == null || stats.totalEffort() == null ? BigDecimal.ZERO : stats.totalEffort();
        return new FeatureDto(feature.getId(), feature.getUid(), feature.getName(), feature.getDescription(),
                feature.getNotes(), feature.getColor(), feature.getBusinessValue(), feature.getType(),
                feature.getRank(), feature.getRelease() == null ? null : feature.getRelease().getId(), state,
                storyCount, doneCount, totalEffort, feature.getCreatedAt(), feature.getDoneAt(), Tags.names(feature.getTags()),
                attachmentCount);
    }
}
