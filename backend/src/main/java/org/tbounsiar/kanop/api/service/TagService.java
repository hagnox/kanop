// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.TagDto;
import org.tbounsiar.kanop.api.dto.TagRequest;
import org.tbounsiar.kanop.api.dto.TagUsageDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TagRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

/**
 * The tag catalogue: global tags managed by administrators, project tags managed by the Product Owner and the
 * Scrum Master. A name is unique among the tags a project can use, ignoring case, so a project tag never takes
 * the name of a global one. Items link to the tag, so a rename or a new colour shows everywhere at once.
 */
@Service
@RequiredArgsConstructor
public class TagService {

    private final TagRepository tagRepository;
    private final PlanningSupport planning;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final FeatureRepository featureRepository;

    /** The tags a project can use: global ones and its own, by name prefix, archived ones only when asked. */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<TagDto> list(Long projectId, String term, boolean includeArchived) {
        return tagRepository.findAvailable(projectId, SearchPatterns.prefix(term), includeArchived).stream()
                .map(TagDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public TagDto get(Long projectId, Long id) {
        return TagDto.of(available(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public TagDto create(Long projectId, TagRequest request) {
        Project project = planning.lockProject(projectId);
        requireProjectName(projectId, request.name(), null);
        Tag tag = new Tag();
        tag.setProject(project);
        fill(tag, request);
        return TagDto.of(tagRepository.save(tag));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public TagDto update(Long projectId, Long id, TagRequest request) {
        planning.lockProject(projectId);
        Tag tag = projectTag(projectId, id);
        requireProjectName(projectId, request.name(), id);
        fill(tag, request);
        return TagDto.of(tag);
    }

    /** The tag disappears from every item that carries it (the links are deleted by the database). */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        tagRepository.delete(projectTag(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public TagUsageDto usage(Long projectId, Long id) {
        return usage(projectTag(projectId, id));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public List<TagDto> listGlobal(String term, boolean includeArchived) {
        return tagRepository.findGlobal(SearchPatterns.prefix(term), includeArchived).stream().map(TagDto::of).toList();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public TagDto getGlobal(Long id) {
        return TagDto.of(globalTag(id));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public TagDto createGlobal(TagRequest request) {
        requireGlobalName(request.name(), null);
        Tag tag = new Tag();
        fill(tag, request);
        return TagDto.of(tagRepository.save(tag));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public TagDto updateGlobal(Long id, TagRequest request) {
        Tag tag = globalTag(id);
        requireGlobalName(request.name(), id);
        fill(tag, request);
        return TagDto.of(tag);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public void deleteGlobal(Long id) {
        tagRepository.delete(globalTag(id));
    }

    /** Items of every project that carry the global tag. */
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public TagUsageDto globalUsage(Long id) {
        return usage(globalTag(id));
    }

    private TagUsageDto usage(Tag tag) {
        return new TagUsageDto(storyRepository.countByTag(tag.getId()), taskRepository.countByTag(tag.getId()),
                featureRepository.countByTag(tag.getId()));
    }

    private Tag available(Long projectId, Long id) {
        return tagRepository.findByIdAndProjectId(id, projectId)
                .or(() -> tagRepository.findByIdAndProjectIsNull(id))
                .orElseThrow(TagService::notFound);
    }

    private Tag projectTag(Long projectId, Long id) {
        return tagRepository.findByIdAndProjectId(id, projectId).orElseThrow(TagService::notFound);
    }

    private Tag globalTag(Long id) {
        return tagRepository.findByIdAndProjectIsNull(id).orElseThrow(TagService::notFound);
    }

    private static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TAG_NOT_FOUND);
    }

    private void requireProjectName(Long projectId, String name, Long id) {
        String key = Tag.key(name);
        if (tagRepository.globalNameTaken(key, null)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TAG_NAME_TAKEN,
                    "A global tag is already named " + name.strip());
        }
        if (tagRepository.projectNameTaken(projectId, key, id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TAG_NAME_TAKEN,
                    "A tag of this project is already named " + name.strip());
        }
    }

    private void requireGlobalName(String name, Long id) {
        String key = Tag.key(name);
        if (tagRepository.globalNameTaken(key, id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TAG_NAME_TAKEN,
                    "A global tag is already named " + name.strip());
        }
        long projects = tagRepository.countProjectsWithName(key);
        if (projects > 0) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TAG_NAME_TAKEN,
                    projects + " project(s) already have a tag named " + name.strip());
        }
    }

    private static void fill(Tag tag, TagRequest request) {
        String color = request.color().strip().toLowerCase(Locale.ROOT);
        if (!Tag.PALETTE.contains(color)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "color must be one of " + String.join(", ", Tag.PALETTE));
        }
        tag.setName(request.name().strip());
        tag.setColor(color);
        String description = request.description() == null ? null : request.description().strip();
        tag.setDescription(description == null || description.isEmpty() ? null : description);
        tag.setArchived(Boolean.TRUE.equals(request.archived()));
    }
}
