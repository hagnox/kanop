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
import org.tbounsiar.kanop.api.dto.AutoPlanRequest;
import org.tbounsiar.kanop.api.dto.ReleaseDto;
import org.tbounsiar.kanop.api.dto.ReleaseRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.service.ReleaseService;
import org.tbounsiar.kanop.api.service.StoryPlanningService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/releases")
@RequiredArgsConstructor
public class ReleaseController {

    private final ReleaseService releaseService;
    private final StoryPlanningService planningService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<ReleaseDto> list(@PathVariable Long projectId) {
        return releaseService.list(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ReleaseDto create(@PathVariable Long projectId, @Valid @RequestBody ReleaseRequest request) {
        return releaseService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public ReleaseDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return releaseService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public ReleaseDto update(@PathVariable Long projectId, @PathVariable Long id,
                             @Valid @RequestBody ReleaseRequest request) {
        return releaseService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        releaseService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/activate")
    public ReleaseDto activate(@PathVariable Long projectId, @PathVariable Long id) {
        return releaseService.activate(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/close")
    public ReleaseDto close(@PathVariable Long projectId, @PathVariable Long id) {
        return releaseService.close(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/reopen")
    public ReleaseDto reopen(@PathVariable Long projectId, @PathVariable Long id) {
        return releaseService.reopen(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/auto-plan")
    public List<StoryDto> autoPlan(@PathVariable Long projectId, @PathVariable Long id,
                                   @Valid @RequestBody AutoPlanRequest request) {
        return planningService.autoPlanRelease(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/unplan-all")
    public List<StoryDto> unplanAll(@PathVariable Long projectId, @PathVariable Long id) {
        return planningService.unplanRelease(projectId, id);
    }
}
