// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.repository.PortfolioMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;

import static org.tbounsiar.kanop.api.model.ProjectRole.PRODUCT_OWNER;
import static org.tbounsiar.kanop.api.model.ProjectRole.SCRUM_MASTER;

/**
 * Roles of users in projects, merged from the project rows (Product Owner, Stakeholder), the row of the
 * project's team (Scrum Master, Team Member), team ownership (the owner acts as Product Owner and
 * Scrum Master of every project of the team) and the project's portfolio (a business owner acts as Product Owner, a
 * portfolio stakeholder as Stakeholder). No authorization: callers check it.
 */
@Component
@RequiredArgsConstructor
public class ProjectMemberships {

    public record Membership(Set<ProjectRole> roles, boolean owner) {

        public boolean member() {
            return owner || !roles.isEmpty();
        }
    }

    private static final String OWNER = "OWNER";
    private static final String PORTFOLIO = "PORTFOLIO_";

    private final ProjectMemberRepository projectMemberRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final PortfolioMemberRepository portfolioMemberRepository;

    public Membership of(Long projectId, Long userId) {
        Set<ProjectRole> roles = EnumSet.noneOf(ProjectRole.class);
        boolean owner = false;
        for (String name : projectMemberRepository.findRoleNames(projectId, userId)) {
            if (OWNER.equals(name)) {
                owner = true;
            } else if (name.startsWith(PORTFOLIO)) {
                roles.add(PortfolioRole.valueOf(name.substring(PORTFOLIO.length())).projectRole());
            } else {
                roles.add(ProjectRole.valueOf(name));
            }
        }
        return new Membership(withOwnerRoles(roles, owner), owner);
    }

    // Merged roles of one user in each of the projects (projects without any role are absent).
    public Map<Long, Set<ProjectRole>> rolesIn(Long userId, Collection<Project> projects) {
        Map<Long, Set<ProjectRole>> roles = new HashMap<>();
        if (projects.isEmpty()) {
            return roles;
        }
        projectMemberRepository.findByUserIdAndProjectIn(userId, projects).forEach(row ->
                rolesOf(roles, row.getProject().getId()).add(row.getRole()));
        Map<Long, ProjectRole> teamRoles = new HashMap<>();
        teamMemberRepository.findByUserIdAndTeamIdIn(userId,
                        projects.stream().map(project -> project.getTeam().getId()).distinct().toList())
                .forEach(row -> teamRoles.put(row.getTeam().getId(), row.getRole().projectRole()));
        Map<Long, ProjectRole> portfolioRoles = new HashMap<>();
        List<Long> portfolioIds = projects.stream().filter(project -> project.getPortfolio() != null)
                .map(project -> project.getPortfolio().getId()).distinct().toList();
        if (!portfolioIds.isEmpty()) {
            portfolioMemberRepository.findByUserIdAndPortfolioIdIn(userId, portfolioIds).forEach(row ->
                    portfolioRoles.put(row.getPortfolio().getId(), row.getRole().projectRole()));
        }
        for (Project project : projects) {
            ProjectRole portfolioRole = project.getPortfolio() == null ? null
                    : portfolioRoles.get(project.getPortfolio().getId());
            if (portfolioRole != null) {
                rolesOf(roles, project.getId()).add(portfolioRole);
            }
            ProjectRole teamRole = teamRoles.get(project.getTeam().getId());
            if (teamRole != null) {
                rolesOf(roles, project.getId()).add(teamRole);
            }
            if (project.getOwner().getId().equals(userId)) {
                withOwnerRoles(rolesOf(roles, project.getId()), true);
            }
        }
        return roles;
    }

    static Set<ProjectRole> withOwnerRoles(Set<ProjectRole> roles, boolean owner) {
        if (owner) {
            roles.addAll(List.of(PRODUCT_OWNER, SCRUM_MASTER));
        }
        return roles;
    }

    private static Set<ProjectRole> rolesOf(Map<Long, Set<ProjectRole>> roles, Long projectId) {
        return roles.computeIfAbsent(projectId, id -> EnumSet.noneOf(ProjectRole.class));
    }
}
