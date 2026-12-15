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
import org.tbounsiar.kanop.api.dto.SavedFilterDto;
import org.tbounsiar.kanop.api.dto.SavedFilterRequest;
import org.tbounsiar.kanop.api.service.SavedFilterService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/saved-filters")
@RequiredArgsConstructor
public class SavedFilterController {

    private final SavedFilterService filterService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<SavedFilterDto> list(@PathVariable Long projectId) {
        return filterService.list(projectId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public SavedFilterDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return filterService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public SavedFilterDto create(@PathVariable Long projectId, @Valid @RequestBody SavedFilterRequest request) {
        return filterService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public SavedFilterDto update(@PathVariable Long projectId, @PathVariable Long id,
                                 @Valid @RequestBody SavedFilterRequest request) {
        return filterService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        filterService.delete(projectId, id);
    }
}
