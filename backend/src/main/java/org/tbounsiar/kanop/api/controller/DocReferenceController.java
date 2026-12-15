// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.DocBacklinkDto;
import org.tbounsiar.kanop.api.dto.DocReferenceDto;
import org.tbounsiar.kanop.api.dto.ResolveDocReferencesRequest;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.service.DocReferenceService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class DocReferenceController {

    private final DocReferenceService referenceService;

    @AccessLevel(TokenLevel.READ)
    @PostMapping("/docs/references/resolve")
    public List<DocReferenceDto> resolve(@PathVariable Long projectId,
                                         @Valid @RequestBody ResolveDocReferencesRequest request) {
        return referenceService.resolve(DocContainer.project(projectId), request.references());
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/stories/{storyId}/doc-pages")
    public List<DocBacklinkDto> storyPages(@PathVariable Long projectId, @PathVariable Long storyId) {
        return referenceService.backlinks(projectId, DocReferenceType.STORY, storyId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/tasks/{taskId}/doc-pages")
    public List<DocBacklinkDto> taskPages(@PathVariable Long projectId, @PathVariable Long taskId) {
        return referenceService.backlinks(projectId, DocReferenceType.TASK, taskId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/features/{featureId}/doc-pages")
    public List<DocBacklinkDto> featurePages(@PathVariable Long projectId, @PathVariable Long featureId) {
        return referenceService.backlinks(projectId, DocReferenceType.FEATURE, featureId);
    }
}
