// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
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
@RequestMapping("/api/v1/admin/tags")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminTagController {

    private final TagService tagService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<TagDto> list(@RequestParam(required = false) String term,
                             @RequestParam(defaultValue = "false") boolean includeArchived) {
        return tagService.listGlobal(term, includeArchived);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public TagDto get(@PathVariable Long id) {
        return tagService.getGlobal(id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}/usage")
    public TagUsageDto usage(@PathVariable Long id) {
        return tagService.globalUsage(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TagDto create(@Valid @RequestBody TagRequest request) {
        return tagService.createGlobal(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public TagDto update(@PathVariable Long id, @Valid @RequestBody TagRequest request) {
        return tagService.updateGlobal(id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        tagService.deleteGlobal(id);
    }
}
