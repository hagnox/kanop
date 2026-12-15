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
import org.tbounsiar.kanop.api.dto.AcceptanceTestDto;
import org.tbounsiar.kanop.api.dto.AcceptanceTestRequest;
import org.tbounsiar.kanop.api.dto.AcceptanceTestStateRequest;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.service.AcceptanceTestService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/stories/{storyId}/acceptance-tests")
@RequiredArgsConstructor
public class AcceptanceTestController {

    private final AcceptanceTestService acceptanceTestService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<AcceptanceTestDto> list(@PathVariable Long projectId, @PathVariable Long storyId) {
        return acceptanceTestService.list(projectId, storyId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public AcceptanceTestDto get(@PathVariable Long projectId, @PathVariable Long storyId, @PathVariable Long id) {
        return acceptanceTestService.get(projectId, storyId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AcceptanceTestDto create(@PathVariable Long projectId, @PathVariable Long storyId,
                                    @Valid @RequestBody AcceptanceTestRequest request) {
        return acceptanceTestService.create(projectId, storyId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public AcceptanceTestDto update(@PathVariable Long projectId, @PathVariable Long storyId, @PathVariable Long id,
                                    @Valid @RequestBody AcceptanceTestRequest request) {
        return acceptanceTestService.update(projectId, storyId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long storyId, @PathVariable Long id) {
        acceptanceTestService.delete(projectId, storyId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/state")
    public AcceptanceTestDto setState(@PathVariable Long projectId, @PathVariable Long storyId,
                                      @PathVariable Long id, @Valid @RequestBody AcceptanceTestStateRequest request) {
        return acceptanceTestService.setState(projectId, storyId, id, request.state());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/rank")
    public List<AcceptanceTestDto> rank(@PathVariable Long projectId, @PathVariable Long storyId,
                                        @PathVariable Long id, @Valid @RequestBody RankRequest request) {
        return acceptanceTestService.rank(projectId, storyId, id, request.rank());
    }
}
