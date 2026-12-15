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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AddDocSectionRequest;
import org.tbounsiar.kanop.api.dto.CreateDocPageRequest;
import org.tbounsiar.kanop.api.dto.DocPageDto;
import org.tbounsiar.kanop.api.dto.DocPageNodeDto;
import org.tbounsiar.kanop.api.dto.DocSectionDto;
import org.tbounsiar.kanop.api.dto.MoveDocPageRequest;
import org.tbounsiar.kanop.api.dto.ReplaceDocFragmentRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocPageRequest;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.service.DocPageService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/docs/pages")
@RequiredArgsConstructor
public class DocPageController {

    private final DocPageService docPageService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<DocPageNodeDto> list(@PathVariable Long projectId) {
        return docPageService.list(DocContainer.project(projectId));
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DocPageDto create(@PathVariable Long projectId, @Valid @RequestBody CreateDocPageRequest request) {
        return docPageService.create(DocContainer.project(projectId), request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{pageId}")
    public DocPageDto get(@PathVariable Long projectId, @PathVariable Long pageId) {
        return docPageService.get(DocContainer.project(projectId), pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{pageId}")
    public DocPageDto update(@PathVariable Long projectId, @PathVariable Long pageId,
                             @Valid @RequestBody UpdateDocPageRequest request) {
        return docPageService.update(DocContainer.project(projectId), pageId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{pageId}/sections")
    public List<DocSectionDto> sections(@PathVariable Long projectId, @PathVariable Long pageId) {
        return docPageService.sections(DocContainer.project(projectId), pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{pageId}/sections")
    public DocPageDto addSection(@PathVariable Long projectId, @PathVariable Long pageId,
                                 @Valid @RequestBody AddDocSectionRequest request) {
        return docPageService.addSection(DocContainer.project(projectId), pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PatchMapping("/{pageId}/body")
    public DocPageDto replaceFragment(@PathVariable Long projectId, @PathVariable Long pageId,
                                      @Valid @RequestBody ReplaceDocFragmentRequest request) {
        return docPageService.replaceFragment(DocContainer.project(projectId), pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{pageId}/move")
    public DocPageNodeDto move(@PathVariable Long projectId, @PathVariable Long pageId,
                               @Valid @RequestBody MoveDocPageRequest request) {
        return docPageService.move(DocContainer.project(projectId), pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{pageId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long pageId) {
        docPageService.delete(DocContainer.project(projectId), pageId);
    }
}
