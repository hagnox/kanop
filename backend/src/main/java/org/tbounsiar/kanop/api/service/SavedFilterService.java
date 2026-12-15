// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.SavedFilterDto;
import org.tbounsiar.kanop.api.dto.SavedFilterRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.SavedFilter;
import org.tbounsiar.kanop.api.repository.ActorRepository;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.SavedFilterRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/**
 * Backlog filters saved under a name. A filter is private to its owner until a Product Owner or a Scrum Master
 * shares it with the project; every reader of the project then sees it. The owner changes and deletes their
 * filter; a Product Owner or a Scrum Master also manages the shared ones, so a shared filter outlives its
 * owner's membership. Another member's private filter answers 404, as if it did not exist.
 */
@Service
@RequiredArgsConstructor
public class SavedFilterService {

    private final SavedFilterRepository filterRepository;
    private final FeatureRepository featureRepository;
    private final ActorRepository actorRepository;
    private final UserRepository userRepository;
    private final PlanningSupport planning;
    private final ProjectSecurity security;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<SavedFilterDto> list(Long projectId) {
        boolean poOrSm = security.isPoOrSm(projectId);
        return filterRepository.findVisible(projectId, CurrentUser.id()).stream()
                .map(filter -> dto(filter, editable(filter, poOrSm)))
                .toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public SavedFilterDto get(Long projectId, Long id) {
        return dto(findVisible(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public SavedFilterDto create(Long projectId, SavedFilterRequest request) {
        SavedFilter filter = new SavedFilter();
        filter.setProject(planning.lockProject(projectId));
        filter.setOwner(userRepository.getReferenceById(CurrentUser.id()));
        if (Boolean.TRUE.equals(request.shared())) {
            requireSharer(projectId);
        }
        requireUniqueName(projectId, request.name(), null);
        fill(projectId, filter, request);
        filterRepository.save(filter);
        return dto(filter);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public SavedFilterDto update(Long projectId, Long id, SavedFilterRequest request) {
        planning.lockProject(projectId);
        SavedFilter filter = findEditable(projectId, id);
        if (Boolean.TRUE.equals(request.shared()) && !filter.isShared()) {
            requireSharer(projectId);
        }
        requireUniqueName(projectId, request.name(), id);
        fill(projectId, filter, request);
        return dto(filter);
    }

    /** Only the filter goes: the stories it matched are not touched. */
    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        filterRepository.delete(findEditable(projectId, id));
    }

    private SavedFilter findVisible(Long projectId, Long id) {
        return filterRepository.findByIdAndProjectId(id, projectId)
                .filter(filter -> filter.isShared() || isOwner(filter))
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SAVED_FILTER_NOT_FOUND));
    }

    private SavedFilter findEditable(Long projectId, Long id) {
        SavedFilter filter = findVisible(projectId, id);
        if (!editable(filter)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "Only its owner, a Product Owner or a Scrum Master may change a shared filter");
        }
        return filter;
    }

    private boolean editable(SavedFilter filter) {
        return editable(filter, security.isPoOrSm(filter.getProject().getId()));
    }

    private static boolean editable(SavedFilter filter, boolean poOrSm) {
        return isOwner(filter) || (filter.isShared() && poOrSm);
    }

    private static boolean isOwner(SavedFilter filter) {
        return filter.getOwner().getId().equals(CurrentUser.id());
    }

    private void requireSharer(Long projectId) {
        if (!security.isPoOrSm(projectId)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "Only a Product Owner or a Scrum Master may share a filter with the project");
        }
    }

    // Unique among the filters the caller sees, so another member's private filter never blocks a name nor
    // reveals it; a member may then see a shared filter named like one of their own private ones.
    private void requireUniqueName(Long projectId, String name, Long ownId) {
        boolean taken = filterRepository.findVisible(projectId, CurrentUser.id()).stream()
                .anyMatch(filter -> !filter.getId().equals(ownId) && filter.getName().equalsIgnoreCase(name.strip()));
        if (taken) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SAVED_FILTER_NAME_TAKEN);
        }
    }

    private void fill(Long projectId, SavedFilter filter, SavedFilterRequest request) {
        filter.setName(request.name().strip());
        filter.setShared(Boolean.TRUE.equals(request.shared()));
        filter.setSearch(blankToNull(request.search()));
        filter.setFeature(request.featureId() == null ? null : feature(projectId, request.featureId()));
        filter.setActor(request.actorId() == null ? null : actor(projectId, request.actorId()));
        filter.setStoryType(request.storyType());
        filter.setTag(blankToNull(request.tag()));
        Set<Long> creators = request.creatorIds() == null ? Set.of() : new HashSet<>(request.creatorIds());
        if (userRepository.findAllById(creators).size() != creators.size()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "creatorIds names a user that does not exist");
        }
        filter.getCreatorIds().clear();
        filter.getCreatorIds().addAll(creators);
    }

    private Feature feature(Long projectId, Long featureId) {
        return featureRepository.findByIdAndProjectId(featureId, projectId).orElseThrow(() ->
                new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                        "featureId " + featureId + " is not a feature of this project"));
    }

    private Actor actor(Long projectId, Long actorId) {
        return actorRepository.findByIdAndProjectId(actorId, projectId).orElseThrow(() ->
                new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                        "actorId " + actorId + " is not an actor of this project"));
    }

    private SavedFilterDto dto(SavedFilter filter) {
        return dto(filter, editable(filter));
    }

    private static SavedFilterDto dto(SavedFilter filter, boolean editable) {
        return SavedFilterDto.of(filter, CurrentUser.id(), editable);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
