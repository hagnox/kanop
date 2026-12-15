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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.InvitationDto;
import org.tbounsiar.kanop.api.dto.InvitationSentDto;
import org.tbounsiar.kanop.api.dto.PortfolioInvitationRequest;
import org.tbounsiar.kanop.api.dto.ProjectInvitationRequest;
import org.tbounsiar.kanop.api.dto.TeamInvitationRequest;
import org.tbounsiar.kanop.api.service.InvitationService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InvitationController {

    private final InvitationService invitationService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/projects/{projectId}/invitations")
    public List<InvitationDto> projectInvitations(@PathVariable Long projectId) {
        return invitationService.listForProject(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/projects/{projectId}/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    public InvitationSentDto inviteToProject(@PathVariable Long projectId,
                                             @Valid @RequestBody ProjectInvitationRequest request) {
        return invitationService.inviteToProject(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/projects/{projectId}/invitations/{invitationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeFromProject(@PathVariable Long projectId, @PathVariable Long invitationId) {
        invitationService.revokeFromProject(projectId, invitationId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/teams/{teamId}/invitations")
    public List<InvitationDto> teamInvitations(@PathVariable Long teamId) {
        return invitationService.listForTeam(teamId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/teams/{teamId}/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    public InvitationSentDto inviteToTeam(@PathVariable Long teamId,
                                          @Valid @RequestBody TeamInvitationRequest request) {
        return invitationService.inviteToTeam(teamId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/teams/{teamId}/invitations/{invitationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeFromTeam(@PathVariable Long teamId, @PathVariable Long invitationId) {
        invitationService.revokeFromTeam(teamId, invitationId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/portfolios/{portfolioId}/invitations")
    public List<InvitationDto> portfolioInvitations(@PathVariable Long portfolioId) {
        return invitationService.listForPortfolio(portfolioId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/portfolios/{portfolioId}/invitations")
    @ResponseStatus(HttpStatus.CREATED)
    public InvitationSentDto inviteToPortfolio(@PathVariable Long portfolioId,
                                               @Valid @RequestBody PortfolioInvitationRequest request) {
        return invitationService.inviteToPortfolio(portfolioId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/portfolios/{portfolioId}/invitations/{invitationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeFromPortfolio(@PathVariable Long portfolioId, @PathVariable Long invitationId) {
        invitationService.revokeFromPortfolio(portfolioId, invitationId);
    }
}
