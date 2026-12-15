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
import org.tbounsiar.kanop.api.dto.ActorDto;
import org.tbounsiar.kanop.api.dto.ActorRequest;
import org.tbounsiar.kanop.api.service.ActorService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/actors")
@RequiredArgsConstructor
public class ActorController {

    private final ActorService actorService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<ActorDto> list(@PathVariable Long projectId) {
        return actorService.list(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ActorDto create(@PathVariable Long projectId, @Valid @RequestBody ActorRequest request) {
        return actorService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public ActorDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return actorService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public ActorDto update(@PathVariable Long projectId, @PathVariable Long id,
                             @Valid @RequestBody ActorRequest request) {
        return actorService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        actorService.delete(projectId, id);
    }
}
