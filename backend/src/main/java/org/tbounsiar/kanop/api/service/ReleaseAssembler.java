// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.dto.References;
import org.tbounsiar.kanop.api.dto.ReleaseDto;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ReleaseSprintCount;
import org.tbounsiar.kanop.api.repository.ReleaseStoryStats;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

@Component
@RequiredArgsConstructor
public class ReleaseAssembler {

    private final SprintRepository sprintRepository;
    private final StoryRepository storyRepository;
    private final FeatureRepository featureRepository;
    private final AttachmentCounts attachmentCounts;

    public List<ReleaseDto> toDtos(List<Release> releases) {
        if (releases.isEmpty()) {
            return List.of();
        }
        Collection<Long> ids = releases.stream().map(Release::getId).toList();
        Map<Long, ReleaseSprintCount> counts = PlanningSupport.index(sprintRepository.countByRelease(ids),
                ReleaseSprintCount::releaseId);
        Map<Long, ReleaseStoryStats> stats = PlanningSupport.index(storyRepository.findReleaseStats(ids),
                ReleaseStoryStats::releaseId);
        Map<Long, List<Long>> features = featureRepository.findByReleaseIdInOrderByRank(ids).stream()
                .collect(Collectors.groupingBy(feature -> feature.getRelease().getId(),
                        Collectors.mapping(Feature::getId, Collectors.toCollection(ArrayList::new))));
        Map<Long, Long> attachments = attachmentCounts.of(AttachmentTargetType.RELEASE, ids);
        return releases.stream().map(release -> {
            ReleaseSprintCount count = counts.get(release.getId());
            ReleaseStoryStats stat = stats.get(release.getId());
            return new ReleaseDto(release.getId(), release.getName(), release.getVision(), release.getStartDate(),
                    release.getEndDate(), release.getState(), release.getOrderNumber(),
                    References.release(release.getOrderNumber()), release.getInProgressAt(),
                    release.getDoneAt(), count == null ? 0 : count.count(),
                    count == null || count.openCount() == null ? 0 : count.openCount(),
                    features.getOrDefault(release.getId(), List.of()),
                    stat == null || stat.plannedEffort() == null ? BigDecimal.ZERO : stat.plannedEffort(),
                    stat == null || stat.doneEffort() == null ? BigDecimal.ZERO : stat.doneEffort(),
                    attachments.getOrDefault(release.getId(), 0L));
        }).toList();
    }
}
