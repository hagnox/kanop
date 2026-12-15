// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.PortfolioInvitationRequest;
import org.tbounsiar.kanop.api.dto.ProjectInvitationRequest;
import org.tbounsiar.kanop.api.dto.TeamInvitationRequest;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.service.InvitationService;

@Component
@RequiredArgsConstructor
public class InvitationTools {

    private final ToolSupport support;
    private final InvitationService invitations;

    @McpTool(name = "list_project_invitations", description = "List the pending e-mail invitations of a project (Scrum Master or owner), with the invited role, who invited and when the link expires; expired ones are flagged until renewed or revoked.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listProjectInvitations(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> invitations.listForProject(projectId));
    }

    @McpTool(name = "create_project_invitation", description = "Invite an e-mail address to a project as PRODUCT_OWNER, or STAKEHOLDER on a private project (Scrum Master or owner). The address gets a link to register; an account with that address gets the role at its next sign-in. Inviting the same address again changes the role and replaces the link. Without a mail server nothing is sent: the answer carries the link (mailSent false) to pass on by hand. The link expires after 14 days.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = true))
    public Object inviteToProject(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "E-mail address to invite") String email,
            @McpToolParam(description = "PRODUCT_OWNER or STAKEHOLDER") ProjectRole role) {
        return support.call(() -> invitations.inviteToProject(projectId,
                support.validated(new ProjectInvitationRequest(email, role))));
    }

    @McpTool(name = "delete_project_invitation", description = "Destructive: revoke a pending invitation of a project; its link stops working.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object revokeProjectInvitation(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the invitation") Long invitationId) {
        return support.run(() -> invitations.revokeFromProject(projectId, invitationId));
    }

    @McpTool(name = "list_team_invitations", description = "List the pending e-mail invitations of a team (owner or Scrum Master), with the invited role, who invited and when the link expires; expired ones are flagged until renewed or revoked.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listTeamInvitations(
            @McpToolParam(description = "Numeric id of the team") Long teamId) {
        return support.call(() -> invitations.listForTeam(teamId));
    }

    @McpTool(name = "create_team_invitation", description = "Invite an e-mail address to a team as SCRUM_MASTER or TEAM_MEMBER (owner or Scrum Master); the role applies to every project of the team. The address gets a link to register; an account with that address gets the role at its next sign-in. Inviting the same address again changes the role and replaces the link. Without a mail server nothing is sent: the answer carries the link (mailSent false) to pass on by hand. The link expires after 14 days.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = true))
    public Object inviteToTeam(
            @McpToolParam(description = "Numeric id of the team") Long teamId,
            @McpToolParam(description = "E-mail address to invite") String email,
            @McpToolParam(description = "SCRUM_MASTER or TEAM_MEMBER") TeamRole role) {
        return support.call(() -> invitations.inviteToTeam(teamId,
                support.validated(new TeamInvitationRequest(email, role))));
    }

    @McpTool(name = "delete_team_invitation", description = "Destructive: revoke a pending invitation of a team; its link stops working.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object revokeTeamInvitation(
            @McpToolParam(description = "Numeric id of the team") Long teamId,
            @McpToolParam(description = "Numeric id of the invitation") Long invitationId) {
        return support.run(() -> invitations.revokeFromTeam(teamId, invitationId));
    }

    @McpTool(name = "list_portfolio_invitations", description = "List the pending e-mail invitations of a portfolio (business owner), with the invited role, who invited and when the link expires; expired ones are flagged until renewed or revoked.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listPortfolioInvitations(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId) {
        return support.call(() -> invitations.listForPortfolio(portfolioId));
    }

    @McpTool(name = "create_portfolio_invitation", description = "Invite an e-mail address to a portfolio as BUSINESS_OWNER or STAKEHOLDER (business owner). The address gets a link to register; an account with that address joins at its next sign-in, unless it is already a member. Inviting the same address again changes the role and replaces the link. Without a mail server nothing is sent: the answer carries the link (mailSent false) to pass on by hand. The link expires after 14 days.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = true))
    public Object inviteToPortfolio(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId,
            @McpToolParam(description = "E-mail address to invite") String email,
            @McpToolParam(description = "BUSINESS_OWNER or STAKEHOLDER") PortfolioRole role) {
        return support.call(() -> invitations.inviteToPortfolio(portfolioId,
                support.validated(new PortfolioInvitationRequest(email, role))));
    }

    @McpTool(name = "delete_portfolio_invitation", description = "Destructive: revoke a pending invitation of a portfolio; its link stops working.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object revokePortfolioInvitation(
            @McpToolParam(description = "Numeric id of the portfolio") Long portfolioId,
            @McpToolParam(description = "Numeric id of the invitation") Long invitationId) {
        return support.run(() -> invitations.revokeFromPortfolio(portfolioId, invitationId));
    }
}
