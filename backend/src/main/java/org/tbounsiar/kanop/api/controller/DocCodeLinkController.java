// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.DocPageCodeLinkDto;
import org.tbounsiar.kanop.api.dto.DocPageToReviewDto;
import org.tbounsiar.kanop.api.dto.SetDocPageCodeLinkRequest;
import org.tbounsiar.kanop.api.service.DocCodeLinkService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/docs")
@RequiredArgsConstructor
public class DocCodeLinkController {

    private final DocCodeLinkService codeLinks;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/pages/{pageId}/code-link")
    public DocPageCodeLinkDto get(@PathVariable Long projectId, @PathVariable Long pageId) {
        return codeLinks.get(projectId, pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/pages/{pageId}/code-link")
    public DocPageCodeLinkDto set(@PathVariable Long projectId, @PathVariable Long pageId,
                                  @Valid @RequestBody SetDocPageCodeLinkRequest request) {
        return codeLinks.set(projectId, pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/pages/{pageId}/code-link")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long pageId) {
        codeLinks.delete(projectId, pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/pages/{pageId}/reviewed")
    public DocPageCodeLinkDto markReviewed(@PathVariable Long projectId, @PathVariable Long pageId) {
        return codeLinks.markReviewed(projectId, pageId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/reviews")
    public List<DocPageToReviewDto> toReview(@PathVariable Long projectId) {
        return codeLinks.toReview(projectId);
    }
}
