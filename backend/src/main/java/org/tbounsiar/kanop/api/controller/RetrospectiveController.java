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
import org.tbounsiar.kanop.api.dto.OpenRetrospectiveRequest;
import org.tbounsiar.kanop.api.dto.RetrospectiveActionRequest;
import org.tbounsiar.kanop.api.dto.RetrospectiveBoardDto;
import org.tbounsiar.kanop.api.dto.RetrospectiveCardRequest;
import org.tbounsiar.kanop.api.dto.RetrospectiveSummaryDto;
import org.tbounsiar.kanop.api.service.RetrospectiveService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/retrospectives")
@RequiredArgsConstructor
public class RetrospectiveController {

    private final RetrospectiveService retrospectives;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<RetrospectiveSummaryDto> list(@PathVariable Long projectId,
                                              @RequestParam(required = false) Long sprintId) {
        return retrospectives.list(projectId, sprintId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public RetrospectiveBoardDto open(@PathVariable Long projectId,
                                      @Valid @RequestBody OpenRetrospectiveRequest request) {
        return retrospectives.open(projectId, request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public RetrospectiveBoardDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return retrospectives.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/close")
    public RetrospectiveBoardDto close(@PathVariable Long projectId, @PathVariable Long id) {
        return retrospectives.close(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/cards")
    @ResponseStatus(HttpStatus.CREATED)
    public RetrospectiveBoardDto addCard(@PathVariable Long projectId, @PathVariable Long id,
                                         @Valid @RequestBody RetrospectiveCardRequest request) {
        return retrospectives.addCard(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/cards/{cardId}")
    public RetrospectiveBoardDto updateCard(@PathVariable Long projectId, @PathVariable Long id,
                                            @PathVariable Long cardId,
                                            @Valid @RequestBody RetrospectiveCardRequest request) {
        return retrospectives.updateCard(projectId, id, cardId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}/cards/{cardId}")
    public RetrospectiveBoardDto deleteCard(@PathVariable Long projectId, @PathVariable Long id,
                                            @PathVariable Long cardId) {
        return retrospectives.deleteCard(projectId, id, cardId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/cards/{cardId}/vote")
    public RetrospectiveBoardDto vote(@PathVariable Long projectId, @PathVariable Long id,
                                      @PathVariable Long cardId) {
        return retrospectives.vote(projectId, id, cardId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}/cards/{cardId}/vote")
    public RetrospectiveBoardDto unvote(@PathVariable Long projectId, @PathVariable Long id,
                                        @PathVariable Long cardId) {
        return retrospectives.unvote(projectId, id, cardId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/cards/{cardId}/action")
    @ResponseStatus(HttpStatus.CREATED)
    public RetrospectiveBoardDto createAction(@PathVariable Long projectId, @PathVariable Long id,
                                              @PathVariable Long cardId,
                                              @Valid @RequestBody RetrospectiveActionRequest request) {
        return retrospectives.createAction(projectId, id, cardId, request);
    }
}
