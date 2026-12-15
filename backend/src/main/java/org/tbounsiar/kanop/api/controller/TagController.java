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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.TagDto;
import org.tbounsiar.kanop.api.dto.TagRequest;
import org.tbounsiar.kanop.api.dto.TagUsageDto;
import org.tbounsiar.kanop.api.service.TagService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/tags")
@RequiredArgsConstructor
public class TagController {

    private final TagService tagService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<TagDto> list(@PathVariable Long projectId, @RequestParam(required = false) String term,
                             @RequestParam(defaultValue = "false") boolean includeArchived) {
        return tagService.list(projectId, term, includeArchived);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public TagDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return tagService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/usage")
    public TagUsageDto usage(@PathVariable Long projectId, @PathVariable Long id) {
        return tagService.usage(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TagDto create(@PathVariable Long projectId, @Valid @RequestBody TagRequest request) {
        return tagService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public TagDto update(@PathVariable Long projectId, @PathVariable Long id, @Valid @RequestBody TagRequest request) {
        return tagService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        tagService.delete(projectId, id);
    }
}
