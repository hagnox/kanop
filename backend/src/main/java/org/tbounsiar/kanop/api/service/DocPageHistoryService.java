// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.DocDiffLineDto;
import org.tbounsiar.kanop.api.dto.DocPageDiffDto;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageTextDiffDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionSummaryDto;
import org.tbounsiar.kanop.api.dto.RestoreDocPageVersionRequest;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageVersion;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DocPageVersionRepository;

/**
 * The versions of a page of a project or a space, read by whoever reads the container. A restore saves an old
 * version's content as the next version (history is never rewritten) and needs the page write access.
 */
@Service
@RequiredArgsConstructor
public class DocPageHistoryService {

    private final DocPages pages;
    private final DocPageVersionRepository versionRepository;

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public List<DocPageVersionSummaryDto> list(DocContainer container, Long pageId) {
        return pages.versions(pages.find(container, pageId));
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public DocPageVersionDto get(DocContainer container, Long pageId, int number) {
        DocPageVersion version = version(pages.find(container, pageId), number);
        return new DocPageVersionDto(version.getNumber(), version.getTitle(), version.getBody(),
                summary(version.getAuthor()), version.getCreatedAt());
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public DocPageDiffDto compare(DocContainer container, Long pageId, int from, int to) {
        Comparison comparison = comparison(container, pageId, from, to);
        return new DocPageDiffDto(from, to, comparison.titleChanged(), comparison.lines());
    }

    @PreAuthorize("@docAccess.visible(#container)")
    @Transactional(readOnly = true)
    public DocPageTextDiffDto compareAsText(DocContainer container, Long pageId, int from, int to) {
        Comparison comparison = comparison(container, pageId, from, to);
        String reference = DocPages.reference(comparison.page());
        return new DocPageTextDiffDto(from, to, comparison.older().getTitle(), comparison.newer().getTitle(),
                comparison.titleChanged(), DocLineDiff.unified(reference + " version " + from,
                        reference + " version " + to, comparison.lines()));
    }

    @PreAuthorize("@docAccess.visible(#container) and @docAccess.writable(#container)")
    @Transactional
    public DocPageDto restore(DocContainer container, Long pageId, int number, RestoreDocPageVersionRequest request) {
        pages.lock(container);
        DocPage page = pages.find(container, pageId);
        DocPageVersion version = version(page, number);
        pages.save(page, request.baseVersion(), version.getTitle(), version.getBody());
        return pages.toDto(page);
    }

    private record Comparison(DocPage page, DocPageVersion older, DocPageVersion newer,
                              List<DocDiffLineDto> lines) {

        boolean titleChanged() {
            return !older.getTitle().equals(newer.getTitle());
        }
    }

    private Comparison comparison(DocContainer container, Long pageId, int from, int to) {
        DocPage page = pages.find(container, pageId);
        DocPageVersion older = version(page, from);
        DocPageVersion newer = version(page, to);
        return new Comparison(page, older, newer, DocLineDiff.compare(older.getBody(), newer.getBody()));
    }

    private DocPageVersion version(DocPage page, int number) {
        return versionRepository.findByPageIdAndNumber(page.getId(), number)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.DOC_PAGE_NOT_FOUND,
                        "Version " + number + " of the page does not exist"));
    }

    private static UserSummaryDto summary(User user) {
        return user == null ? null : UserSummaryDto.of(user);
    }
}
