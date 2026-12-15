// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ProjectPreferencesDto;
import org.tbounsiar.kanop.api.dto.ProjectPreferencesRequest;
import org.tbounsiar.kanop.api.service.ProjectPreferencesService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/preferences")
@RequiredArgsConstructor
public class ProjectPreferencesController {

    private final ProjectPreferencesService preferencesService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public ProjectPreferencesDto get(@PathVariable Long projectId) {
        return preferencesService.get(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping
    public ProjectPreferencesDto update(@PathVariable Long projectId,
                                        @Valid @RequestBody ProjectPreferencesRequest request) {
        return preferencesService.update(projectId, request);
    }
}
