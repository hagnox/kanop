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
import org.tbounsiar.kanop.api.dto.AutoPlanRequest;
import org.tbounsiar.kanop.api.dto.SprintDto;
import org.tbounsiar.kanop.api.dto.SprintGenerateRequest;
import org.tbounsiar.kanop.api.dto.SprintRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.service.SprintService;
import org.tbounsiar.kanop.api.service.StoryPlanningService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class SprintController {

    private final SprintService sprintService;
    private final StoryPlanningService planningService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/releases/{releaseId}/sprints")
    public List<SprintDto> listByRelease(@PathVariable Long projectId, @PathVariable Long releaseId) {
        return sprintService.listByRelease(projectId, releaseId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/releases/{releaseId}/sprints")
    @ResponseStatus(HttpStatus.CREATED)
    public SprintDto create(@PathVariable Long projectId, @PathVariable Long releaseId,
                            @Valid @RequestBody SprintRequest request) {
        return sprintService.create(projectId, releaseId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/releases/{releaseId}/sprints/generate")
    @ResponseStatus(HttpStatus.CREATED)
    public List<SprintDto> generate(@PathVariable Long projectId, @PathVariable Long releaseId,
                                    @Valid @RequestBody(required = false) SprintGenerateRequest request) {
        return sprintService.generate(projectId, releaseId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/sprints")
    public List<SprintDto> listByProject(@PathVariable Long projectId,
                                         @RequestParam(required = false) TimeboxState state) {
        return sprintService.listByProject(projectId, state);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/sprints/{id}")
    public SprintDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return sprintService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/sprints/{id}")
    public SprintDto update(@PathVariable Long projectId, @PathVariable Long id,
                            @Valid @RequestBody SprintRequest request) {
        return sprintService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/sprints/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        sprintService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{id}/activate")
    public SprintDto activate(@PathVariable Long projectId, @PathVariable Long id) {
        return sprintService.activate(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{id}/close")
    public SprintDto close(@PathVariable Long projectId, @PathVariable Long id) {
        return sprintService.close(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{id}/reopen")
    public SprintDto reopen(@PathVariable Long projectId, @PathVariable Long id) {
        return sprintService.reopen(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{id}/auto-plan")
    public List<StoryDto> autoPlan(@PathVariable Long projectId, @PathVariable Long id,
                                   @Valid @RequestBody AutoPlanRequest request) {
        return planningService.autoPlan(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/sprints/{id}/unplan-all")
    public List<StoryDto> unplanAll(@PathVariable Long projectId, @PathVariable Long id) {
        return planningService.unplanAll(projectId, id);
    }
}
