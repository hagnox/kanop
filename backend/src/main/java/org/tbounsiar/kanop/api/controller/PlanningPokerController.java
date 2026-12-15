// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.EstimateRequest;
import org.tbounsiar.kanop.api.dto.PokerCardRequest;
import org.tbounsiar.kanop.api.dto.PokerVoteDto;
import org.tbounsiar.kanop.api.service.PlanningPokerService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/poker-votes")
@RequiredArgsConstructor
public class PlanningPokerController {

    private final PlanningPokerService poker;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<PokerVoteDto> list(@PathVariable Long projectId, @RequestParam(required = false) Long storyId) {
        return poker.list(projectId, storyId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PokerVoteDto open(@PathVariable Long projectId, @RequestParam Long storyId) {
        return poker.open(projectId, storyId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{voteId}")
    public PokerVoteDto get(@PathVariable Long projectId, @PathVariable Long voteId) {
        return poker.get(projectId, voteId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{voteId}/card")
    public PokerVoteDto play(@PathVariable Long projectId, @PathVariable Long voteId,
                             @Valid @RequestBody PokerCardRequest request) {
        return poker.play(projectId, voteId, request.card());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{voteId}/reveal")
    public PokerVoteDto reveal(@PathVariable Long projectId, @PathVariable Long voteId) {
        return poker.reveal(projectId, voteId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{voteId}/rounds")
    public PokerVoteDto newRound(@PathVariable Long projectId, @PathVariable Long voteId) {
        return poker.newRound(projectId, voteId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{voteId}/estimate")
    public PokerVoteDto estimate(@PathVariable Long projectId, @PathVariable Long voteId,
                                 @Valid @RequestBody EstimateRequest request) {
        return poker.estimate(projectId, voteId, request.effort());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{voteId}/close")
    public PokerVoteDto close(@PathVariable Long projectId, @PathVariable Long voteId) {
        return poker.close(projectId, voteId);
    }
}
