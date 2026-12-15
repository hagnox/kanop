// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.DocBacklinkDto;
import org.tbounsiar.kanop.api.dto.DocReferenceDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.DocPageLinkRepository;
import org.tbounsiar.kanop.api.repository.DocReferenceRepository;
import org.tbounsiar.kanop.config.security.DocSpaceSecurity;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/**
 * Page references for readers of a project or a space: resolving references as typed in the editor, and the pages
 * that cite a story, a task or a feature. Items and pages of projects or spaces the caller cannot read are left out.
 */
@Service
@RequiredArgsConstructor
public class DocReferenceService {

    private final DocReferences references;
    private final DocReferenceRepository referenceRepository;
    private final DocPageLinkRepository linkRepository;
    private final ProjectSecurity security;
    private final DocSpaceSecurity spaceSecurity;

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public List<DocReferenceDto> resolve(DocContainer container, List<String> texts) {
        return references.resolveForReader(texts.stream().map(DocReferenceExtractor::parse).flatMap(Optional::stream)
                .distinct().toList());
    }

    /** The item must belong to the project (404 otherwise). */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<DocBacklinkDto> backlinks(Long projectId, DocReferenceType type, Long itemId) {
        if (!referenceRepository.exists(type, projectId, itemId)) {
            throw notFound(type);
        }
        Map<Long, Boolean> readable = new HashMap<>();
        Map<Long, Boolean> readableSpaces = new HashMap<>();
        return linkRepository.findCitingPages(type, itemId).stream()
                .filter(page -> page.getSpace() != null
                        ? readableSpaces.computeIfAbsent(page.getSpace().getId(), spaceSecurity::canRead)
                        : readable.computeIfAbsent(page.getProject().getId(), security::canRead))
                .sorted(Comparator.<DocPage, Boolean>comparing(page -> page.getProject() == null
                                || !Objects.equals(page.getProject().getId(), projectId))
                        .thenComparing(DocPage::containerKey)
                        .thenComparing(DocPage::getTitle, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(DocPage::getId))
                .map(DocReferenceService::backlink).toList();
    }

    private static DocBacklinkDto backlink(DocPage page) {
        Project project = page.getProject();
        DocSpace space = page.getSpace();
        return new DocBacklinkDto(page.getId(), page.getUid(), DocPages.reference(page),
                page.parentId(), page.getRank(), page.getTitle(), page.getUpdatedAt(),
                page.getUpdatedBy() == null ? null : UserSummaryDto.of(page.getUpdatedBy()),
                project == null ? null : project.getId(), project == null ? null : project.getPkey(),
                space == null ? null : space.getId(), space == null ? null : space.getPkey());
    }

    private static ApiRuntimeException notFound(DocReferenceType type) {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, switch (type) {
            case STORY -> Code.STORY_NOT_FOUND;
            case TASK -> Code.TASK_NOT_FOUND;
            case FEATURE -> Code.FEATURE_NOT_FOUND;
            case DOC_PAGE -> Code.DOC_PAGE_NOT_FOUND;
        });
    }
}
