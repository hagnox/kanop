// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.Invitation;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.PortfolioMember;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.InvitationRepository;
import org.tbounsiar.kanop.api.repository.PortfolioMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;

/**
 * Gives an account the roles of the unexpired invitations sent to its address, then deletes them. A role the user
 * already holds, or one that does not combine with their roles (a member invited as stakeholder), is dropped with its
 * invitation: an invitation never takes a role away. No authorization: the inviter was checked when inviting.
 */
@Component
@RequiredArgsConstructor
class InvitationAcceptance {

    private final InvitationRepository invitations;
    private final ProjectMemberRepository projectMembers;
    private final TeamMemberRepository teamMembers;
    private final PortfolioMemberRepository portfolioMembers;
    private final TeamMemberships memberships;
    private final AuditTrail auditTrail;

    void acceptAll(User user) {
        Instant now = Instant.now();
        List<Invitation> pending = invitations.findByEmail(user.getEmail()).stream()
                .filter(invitation -> !invitation.isExpired(now))
                .toList();
        for (Invitation invitation : pending) {
            if (invitation.getProject() != null) {
                joinProject(invitation.getProject(), user, invitation.getProjectRole());
            } else if (invitation.getTeam() != null) {
                joinTeam(invitation.getTeam(), user, invitation.getTeamRole());
            } else {
                joinPortfolio(invitation.getPortfolio(), user, invitation.getPortfolioRole());
            }
        }
        invitations.deleteAll(pending);
    }

    private void joinProject(Project project, User user, ProjectRole role) {
        if (project.getOwner().getId().equals(user.getId())) {
            return;
        }
        List<ProjectMember> rows = projectMembers.findByProjectIdAndUserId(project.getId(), user.getId());
        Optional<TeamMember> teamRow = teamMembers.findByTeamIdAndUserId(project.getTeam().getId(), user.getId());
        Set<ProjectRole> current = EnumSet.noneOf(ProjectRole.class);
        rows.forEach(row -> current.add(row.getRole()));
        teamRow.ifPresent(row -> current.add(row.getRole().projectRole()));
        Set<ProjectRole> roles = EnumSet.copyOf(current);
        roles.add(role);
        boolean stakeholderOutOfPlace = role == ProjectRole.STAKEHOLDER && !project.isPrivateProject();
        if (current.contains(role) || stakeholderOutOfPlace || !ProjectMemberService.isAllowedRoleSet(roles)) {
            return;
        }
        ProjectMember member = new ProjectMember();
        member.setProject(project);
        member.setUser(user);
        member.setRole(role);
        projectMembers.save(member);
        auditTrail.record(AuditAction.PROJECT_MEMBER_SET, AuditTarget.project(project),
                user.getUsername() + ": " + roles.stream().map(Enum::name).sorted().toList() + " (invitation)");
    }

    private void joinTeam(Team team, User user, TeamRole role) {
        if (team.getOwner().getId().equals(user.getId())) {
            return;
        }
        Optional<TeamMember> current = teamMembers.findByTeamIdAndUserId(team.getId(), user.getId());
        boolean keep = current.map(row -> row.getSource() != null || row.getRole() == role
                || row.getRole() == TeamRole.SCRUM_MASTER).orElse(false);
        if (keep || memberships.dropsProjectRoles(team, user, role)) {
            return;
        }
        memberships.assign(team, user, role);
        auditTrail.record(AuditAction.TEAM_MEMBER_SET, AuditTarget.team(team),
                user.getUsername() + ": " + role + " (invitation)");
    }

    // Legacy: a member keeps their role, whichever one they were invited with.
    private void joinPortfolio(Portfolio portfolio, User user, PortfolioRole role) {
        if (portfolioMembers.findByPortfolioIdAndUserId(portfolio.getId(), user.getId()).isPresent()) {
            return;
        }
        PortfolioMember member = new PortfolioMember();
        member.setPortfolio(portfolio);
        member.setUser(user);
        member.setRole(role);
        portfolioMembers.save(member);
        auditTrail.record(AuditAction.PORTFOLIO_MEMBER_SET, AuditTarget.portfolio(portfolio),
                user.getUsername() + ": " + role + " (invitation)");
    }
}
