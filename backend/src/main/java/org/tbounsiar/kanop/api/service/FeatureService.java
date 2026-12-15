// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.dto.FeatureRequest;
import org.tbounsiar.kanop.api.event.ItemChange;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.FeatureStats;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

@Service
@RequiredArgsConstructor
public class FeatureService {

    private static final String DEFAULT_COLOR = "#0067e8";

    private final FeatureRepository featureRepository;
    private final StoryRepository storyRepository;
    private final ProjectRepository projectRepository;
    private final ReleaseRepository releaseRepository;
    private final RankingService rankingService;
    private final DomainEvents events;
    private final FeatureAssembler assembler;
    private final TagCatalog tagCatalog;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<FeatureDto> list(Long projectId) {
        return assembler.toDtos(featureRepository.findByProjectIdOrderByRank(projectId));
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public FeatureDto get(Long projectId, Long id) {
        return assembler.toDtos(List.of(find(projectId, id))).getFirst();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public FeatureDto create(Long projectId, FeatureRequest request) {
        Project project = lockProject(projectId);
        if (featureRepository.existsByProjectIdAndName(projectId, request.name())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.FEATURE_NAME_TAKEN);
        }
        Feature feature = new Feature();
        feature.setProject(project);
        feature.setUid(featureRepository.findMaxUid(projectId).orElse(0) + 1);
        feature.setRank(featureRepository.findMaxRank(projectId).orElse(0) + 1);
        apply(feature, request);
        linkRelease(feature, request.releaseId());
        featureRepository.save(feature);
        return publish(feature, ItemChange.CREATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public FeatureDto update(Long projectId, Long id, FeatureRequest request) {
        lockProject(projectId);
        Feature feature = find(projectId, id);
        if (featureRepository.existsByProjectIdAndNameAndIdNot(projectId, request.name(), id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.FEATURE_NAME_TAKEN);
        }
        apply(feature, request);
        linkRelease(feature, request.releaseId());
        return publish(feature, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        lockProject(projectId);
        Feature feature = find(projectId, id);
        storyRepository.findByFeatureId(id).forEach(story -> story.setFeature(null));
        List<Feature> remaining = rankingService.without(
                featureRepository.findByProjectIdOrderByRank(projectId), feature);
        events.item(CommentTargetType.FEATURE, ItemChange.DELETED, projectId, id, assembler.toDtos(List.of(feature)).getFirst());
        featureRepository.delete(feature);
        rankingService.assign(remaining, Feature::setRank);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public List<FeatureDto> rank(Long projectId, Long id, int rank) {
        lockProject(projectId);
        Feature feature = find(projectId, id);
        List<Feature> ordered = rankingService.moved(featureRepository.findByProjectIdOrderByRank(projectId),
                feature, rank);
        rankingService.assign(ordered, Feature::setRank);
        return assembler.toDtos(ordered);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public FeatureDto markDone(Long projectId, Long id) {
        lockProject(projectId);
        Feature feature = find(projectId, id);
        FeatureStats stats = assembler.stats(List.of(feature)).get(id);
        if (stats != null && stats.storyCount() > stats.doneCount()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.FEATURE_HAS_OPEN_STORIES);
        }
        if (feature.getDoneAt() == null) {
            feature.setDoneAt(Instant.now());
        }
        return publish(feature, ItemChange.UPDATED);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public FeatureDto reopen(Long projectId, Long id) {
        lockProject(projectId);
        Feature feature = find(projectId, id);
        feature.setDoneAt(null);
        return publish(feature, ItemChange.UPDATED);
    }

    private FeatureDto publish(Feature feature, ItemChange change) {
        FeatureDto dto = assembler.toDtos(List.of(feature)).getFirst();
        events.item(CommentTargetType.FEATURE, change, feature.getProject().getId(), feature.getId(), dto);
        return dto;
    }

    private void apply(Feature feature, FeatureRequest request) {
        feature.setName(request.name());
        feature.setDescription(request.description());
        feature.setNotes(request.notes());
        feature.setColor(request.color() == null ? DEFAULT_COLOR : request.color());
        feature.setBusinessValue(request.businessValue());
        feature.setType(request.type() == null ? FeatureType.FUNCTIONAL : request.type());
        tagCatalog.replace(feature.getProject().getId(), feature.getTags(), request.tags());
    }

    private void linkRelease(Feature feature, Long releaseId) {
        if (releaseId == null) {
            feature.setRelease(null);
            return;
        }
        feature.setRelease(releaseRepository.findByIdAndProjectId(releaseId, feature.getProject().getId())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RELEASE_NOT_FOUND)));
    }

    private Feature find(Long projectId, Long id) {
        return featureRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.FEATURE_NOT_FOUND));
    }

    private Project lockProject(Long projectId) {
        return projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }
}
