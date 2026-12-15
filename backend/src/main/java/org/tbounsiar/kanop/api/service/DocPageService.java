// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AddDocSectionRequest;
import org.tbounsiar.kanop.api.dto.CreateDocPageRequest;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageNodeDto;
import org.tbounsiar.kanop.api.dto.DocPageSectionDto;
import org.tbounsiar.kanop.api.dto.DocSectionDto;
import org.tbounsiar.kanop.api.dto.MoveDocPageRequest;
import org.tbounsiar.kanop.api.dto.ReplaceDocFragmentRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocPageRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.DocPageConflictException;
import org.tbounsiar.kanop.api.exception.ValidationException;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;

/**
 * The page tree of a project or a documentation space. A project's pages are read by whoever reads the project and
 * written by the Product Owner, the Scrum Master and the team members while the project is not archived; a space's
 * pages are read by its members and written by its writers and managers. Administrators do everything.
 */
@Service
@RequiredArgsConstructor
public class DocPageService {

    private final DocPages pages;
    private final DocPageOperations operations;

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public List<DocPageNodeDto> list(DocContainer container) {
        return operations.list(container);
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public DocPageDto get(DocContainer container, Long pageId) {
        return operations.get(container, pageId);
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public DocPageDto create(DocContainer container, CreateDocPageRequest request) {
        return operations.create(container, request);
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public DocPageDto update(DocContainer container, Long pageId, UpdateDocPageRequest request) {
        return operations.update(container, pageId, request);
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public List<DocSectionDto> sections(DocContainer container, Long pageId) {
        return DocSections.sections(pages.find(container, pageId).getBody()).stream()
                .map(section -> new DocSectionDto(section.heading(), section.level(), section.anchor(),
                        section.text()))
                .toList();
    }

    /**
     * The section whose anchor is {@code name}, else the first whose heading is {@code name} ignoring case; the
     * intro (text before the first heading) has the anchor {@code intro}.
     */
    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public DocPageSectionDto section(DocContainer container, Long pageId, String name) {
        DocPage page = pages.find(container, pageId);
        return DocSections.find(page.getBody(), name)
                .map(section -> new DocPageSectionDto(page.getId(), page.getCurrentVersion(), section.heading(),
                        section.level(), section.anchor(), section.text()))
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.DOC_PAGE_NOT_FOUND,
                        "The page has no section with this heading or anchor"));
    }

    /**
     * Saves the body with the one occurrence of the original fragment replaced. On a stale base version the
     * fragment still applies when nobody changed it (another part of the page was edited); a fragment that is
     * absent or repeated in the current body, or a base version ahead of it, is a conflict.
     */
    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public DocPageDto replaceFragment(DocContainer container, Long pageId, ReplaceDocFragmentRequest request) {
        pages.lock(container);
        DocPage page = pages.find(container, pageId);
        int current = page.getCurrentVersion();
        if (request.baseVersion() > current) {
            throw new DocPageConflictException(request.baseVersion(), current);
        }
        String body = DocSections.replaceOnce(page.getBody(), request.original(), request.replacement())
                .orElseThrow(() -> new DocPageConflictException(request.baseVersion(), current));
        saveEditedBody(page, current, body, "replacement");
        return pages.toDto(page);
    }

    /**
     * Saves the body with a new section inserted after the section the client read, or at the end of the body. Like
     * a fragment replacement, a stale base version still applies when that section is unchanged; a section that
     * changed, is absent or repeated in the current body, or a base version ahead of it, is a conflict.
     */
    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public DocPageDto addSection(DocContainer container, Long pageId, AddDocSectionRequest request) {
        pages.lock(container);
        DocPage page = pages.find(container, pageId);
        int current = page.getCurrentVersion();
        if (request.baseVersion() > current) {
            throw new DocPageConflictException(request.baseVersion(), current);
        }
        // An open code block would turn every section after the new one into code.
        if (DocSections.leavesFenceOpen(request.text())) {
            throw new ValidationException(Map.of("text", "leaves a code block open"));
        }
        String body = page.getBody();
        int at = DocSections.insertionPoint(body, request.after())
                .orElseThrow(() -> new DocPageConflictException(request.baseVersion(), current));
        if (at == body.length() && DocSections.leavesFenceOpen(body)) {
            throw new ValidationException(Map.of("after", "the page ends inside a code block that is not closed"));
        }
        String section = DocSections.markdown(request.level(), request.heading(), request.text());
        saveEditedBody(page, current, DocSections.insert(body, at, section), "text");
        return pages.toDto(page);
    }

    private void saveEditedBody(DocPage page, int current, String body, String field) {
        if (body.getBytes(StandardCharsets.UTF_8).length > DocPage.MAX_BODY_BYTES) {
            throw new ValidationException(Map.of(field,
                    "makes the body larger than " + DocPage.MAX_BODY_BYTES + " bytes in UTF-8"));
        }
        pages.save(page, current, page.getTitle(), body);
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public DocPageNodeDto move(DocContainer container, Long pageId, MoveDocPageRequest request) {
        return operations.move(container, pageId, request);
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public void delete(DocContainer container, Long pageId) {
        operations.delete(container, pageId);
    }
}
