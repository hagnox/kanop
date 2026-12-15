// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AddDocSectionRequest;
import org.tbounsiar.kanop.api.dto.CreateDocPageRequest;
import org.tbounsiar.kanop.api.dto.DocPageDiffDto;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageNodeDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionDto;
import org.tbounsiar.kanop.api.dto.DocPageVersionSummaryDto;
import org.tbounsiar.kanop.api.dto.DocReferenceDto;
import org.tbounsiar.kanop.api.dto.DocSectionDto;
import org.tbounsiar.kanop.api.dto.MoveDocPageRequest;
import org.tbounsiar.kanop.api.dto.ReplaceDocFragmentRequest;
import org.tbounsiar.kanop.api.dto.ResolveDocReferencesRequest;
import org.tbounsiar.kanop.api.dto.RestoreDocPageVersionRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocPageRequest;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.service.DocPageHistoryService;
import org.tbounsiar.kanop.api.service.DocPageService;
import org.tbounsiar.kanop.api.service.DocReferenceService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/** The pages of a documentation space: the same operations as the pages of a project, under the space. */
@RestController
@RequestMapping("/api/v1/doc-spaces/{spaceId}")
@RequiredArgsConstructor
public class DocSpacePageController {

    private final DocPageService pageService;
    private final DocPageHistoryService historyService;
    private final DocReferenceService referenceService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages")
    public List<DocPageNodeDto> list(@PathVariable Long spaceId) {
        return pageService.list(DocContainer.space(spaceId));
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/pages")
    @ResponseStatus(HttpStatus.CREATED)
    public DocPageDto create(@PathVariable Long spaceId, @Valid @RequestBody CreateDocPageRequest request) {
        return pageService.create(DocContainer.space(spaceId), request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}")
    public DocPageDto get(@PathVariable Long spaceId, @PathVariable Long pageId) {
        return pageService.get(DocContainer.space(spaceId), pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/pages/{pageId}")
    public DocPageDto update(@PathVariable Long spaceId, @PathVariable Long pageId,
                             @Valid @RequestBody UpdateDocPageRequest request) {
        return pageService.update(DocContainer.space(spaceId), pageId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}/sections")
    public List<DocSectionDto> sections(@PathVariable Long spaceId, @PathVariable Long pageId) {
        return pageService.sections(DocContainer.space(spaceId), pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/pages/{pageId}/sections")
    public DocPageDto addSection(@PathVariable Long spaceId, @PathVariable Long pageId,
                                 @Valid @RequestBody AddDocSectionRequest request) {
        return pageService.addSection(DocContainer.space(spaceId), pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PatchMapping("/pages/{pageId}/body")
    public DocPageDto replaceFragment(@PathVariable Long spaceId, @PathVariable Long pageId,
                                      @Valid @RequestBody ReplaceDocFragmentRequest request) {
        return pageService.replaceFragment(DocContainer.space(spaceId), pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/pages/{pageId}/move")
    public DocPageNodeDto move(@PathVariable Long spaceId, @PathVariable Long pageId,
                               @Valid @RequestBody MoveDocPageRequest request) {
        return pageService.move(DocContainer.space(spaceId), pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/pages/{pageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long spaceId, @PathVariable Long pageId) {
        pageService.delete(DocContainer.space(spaceId), pageId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}/versions")
    public List<DocPageVersionSummaryDto> versions(@PathVariable Long spaceId, @PathVariable Long pageId) {
        return historyService.list(DocContainer.space(spaceId), pageId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}/versions/{number}")
    public DocPageVersionDto version(@PathVariable Long spaceId, @PathVariable Long pageId,
                                     @PathVariable int number) {
        return historyService.get(DocContainer.space(spaceId), pageId, number);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}/diff")
    public DocPageDiffDto compare(@PathVariable Long spaceId, @PathVariable Long pageId,
                                  @RequestParam int from, @RequestParam int to) {
        return historyService.compare(DocContainer.space(spaceId), pageId, from, to);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/pages/{pageId}/versions/{number}/restore")
    public DocPageDto restore(@PathVariable Long spaceId, @PathVariable Long pageId, @PathVariable int number,
                              @Valid @RequestBody RestoreDocPageVersionRequest request) {
        return historyService.restore(DocContainer.space(spaceId), pageId, number, request);
    }

    @AccessLevel(TokenLevel.READ)
    @PostMapping("/references/resolve")
    public List<DocReferenceDto> resolve(@PathVariable Long spaceId,
                                         @Valid @RequestBody ResolveDocReferencesRequest request) {
        return referenceService.resolve(DocContainer.space(spaceId), request.references());
    }
}
