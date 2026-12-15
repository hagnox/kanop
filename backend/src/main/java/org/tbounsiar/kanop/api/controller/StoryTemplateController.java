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
import org.tbounsiar.kanop.api.dto.ApplyTemplateRequest;
import org.tbounsiar.kanop.api.dto.ApplyTemplateResult;
import org.tbounsiar.kanop.api.dto.StoryTemplateDto;
import org.tbounsiar.kanop.api.dto.StoryTemplateRequest;
import org.tbounsiar.kanop.api.service.StoryTemplateService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class StoryTemplateController {

    private final StoryTemplateService templateService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/story-templates")
    public List<StoryTemplateDto> list(@PathVariable Long projectId) {
        return templateService.list(projectId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/story-templates/{id}")
    public StoryTemplateDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return templateService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/story-templates")
    @ResponseStatus(HttpStatus.CREATED)
    public StoryTemplateDto create(@PathVariable Long projectId, @Valid @RequestBody StoryTemplateRequest request) {
        return templateService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/story-templates/{id}")
    public StoryTemplateDto update(@PathVariable Long projectId, @PathVariable Long id,
                                   @Valid @RequestBody StoryTemplateRequest request) {
        return templateService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/story-templates/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        templateService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/stories/{storyId}/apply-template")
    public ApplyTemplateResult apply(@PathVariable Long projectId, @PathVariable Long storyId,
                                     @Valid @RequestBody ApplyTemplateRequest request) {
        return templateService.apply(projectId, storyId, request);
    }
}
