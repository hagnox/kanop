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
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.dto.FeatureRequest;
import org.tbounsiar.kanop.api.dto.RankRequest;
import org.tbounsiar.kanop.api.service.FeatureService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/features")
@RequiredArgsConstructor
public class FeatureController {

    private final FeatureService featureService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<FeatureDto> list(@PathVariable Long projectId) {
        return featureService.list(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FeatureDto create(@PathVariable Long projectId, @Valid @RequestBody FeatureRequest request) {
        return featureService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public FeatureDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return featureService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public FeatureDto update(@PathVariable Long projectId, @PathVariable Long id,
                             @Valid @RequestBody FeatureRequest request) {
        return featureService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        featureService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/rank")
    public List<FeatureDto> rank(@PathVariable Long projectId, @PathVariable Long id,
                                 @Valid @RequestBody RankRequest request) {
        return featureService.rank(projectId, id, request.rank());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/done")
    public FeatureDto markDone(@PathVariable Long projectId, @PathVariable Long id) {
        return featureService.markDone(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/reopen")
    public FeatureDto reopen(@PathVariable Long projectId, @PathVariable Long id) {
        return featureService.reopen(projectId, id);
    }
}
