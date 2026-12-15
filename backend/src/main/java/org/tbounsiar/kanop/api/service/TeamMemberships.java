// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.UniqueConstraints;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;

import static org.tbounsiar.kanop.api.model.ProjectRole.PRODUCT_OWNER;
import static org.tbounsiar.kanop.api.model.ProjectRole.STAKEHOLDER;

/**
 * Creates teams and writes team rows with the legacy normalisation: a Product Owner who becomes a plain team
 * member loses PO, and a stakeholder who joins the team in any role loses SH, in every project of the team.
 * No authorization: callers check it.
 */
@Component
@RequiredArgsConstructor
class TeamMemberships {

    private static final int NAME_LENGTH = 255;

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final MappedRows mappedRows;

    Team create(String name, String description, User owner) {
        String trimmed = name.trim();
        if (teamRepository.existsByNameIgnoreCase(trimmed)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TEAM_NAME_TAKEN);
        }
        Team team = new Team();
        team.setName(trimmed);
        team.setDescription(description);
        team.setOwner(owner);
        saveAndFlush(team);
        assign(team, owner, TeamRole.SCRUM_MASTER);
        return team;
    }

    // A project created without a team gets one named after it; creating a project never fails on the name.
    Team createFor(Project project, User owner) {
        return create(uniqueName(project.getName(), project.getPkey()), null, owner);
    }

    // Same rule as the V26 migration: the name, then "name (KEY)", then "name (KEY) [n]"; each base is cut so
    // that the suffix fits the column.
    String uniqueName(String name, String pkey) {
        String candidate = fit(name.trim(), "");
        if (!teamRepository.existsByNameIgnoreCase(candidate)) {
            return candidate;
        }
        String keyed = fit(name.trim(), " (" + pkey + ")");
        candidate = keyed;
        for (int n = 2; teamRepository.existsByNameIgnoreCase(candidate); n++) {
            candidate = fit(keyed, " [" + n + "]");
        }
        return candidate;
    }

    private static String fit(String base, String suffix) {
        int room = NAME_LENGTH - suffix.length();
        return (base.length() > room ? base.substring(0, room) : base) + suffix;
    }

    // Leaving a team, or being removed from it, also drops the user's Product Owner and Stakeholder rows in
    // every project of the team. Nothing changes when one of the rows is managed by a mapping.
    void remove(Team team, TeamMember row) {
        mappedRows.requireManual(row.getSource());
        removeManaged(team, row);
    }

    // For the writer that owns the row (SCIM): only the project rows are still checked.
    void removeManaged(Team team, TeamMember row) {
        List<ProjectMember> projectRows = projectMemberRepository.findByUserIdAndProjectTeamId(
                row.getUser().getId(), team.getId());
        projectRows.forEach(projectRow -> mappedRows.requireManual(projectRow.getSource()));
        projectMemberRepository.deleteAll(projectRows);
        teamMemberRepository.delete(row);
    }

    void rename(Team team, String name, String description) {
        String trimmed = name.trim();
        if (teamRepository.existsByNameIgnoreCaseAndIdNot(trimmed, team.getId())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TEAM_NAME_TAKEN);
        }
        team.setName(trimmed);
        team.setDescription(description);
        saveAndFlush(team);
    }

    // The name check races with a concurrent request; the unique constraint settles it inside the call.
    private void saveAndFlush(Team team) {
        try {
            teamRepository.saveAndFlush(team);
        } catch (DataIntegrityViolationException exception) {
            if (UniqueConstraints.violates(exception, "uk_team_name")) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TEAM_NAME_TAKEN);
            }
            throw exception;
        }
    }

    // The row becomes manual: the caller already refused rows managed by a mapping.
    TeamMember assign(Team team, User user, TeamRole role) {
        return assign(team, user, role, null);
    }

    TeamMember assign(Team team, User user, TeamRole role, String source) {
        TeamMember row = teamMemberRepository.findByTeamIdAndUserId(team.getId(), user.getId()).orElseGet(() -> {
            TeamMember created = new TeamMember();
            created.setTeam(team);
            created.setUser(user);
            return created;
        });
        row.setRole(role);
        row.setSource(source);
        teamMemberRepository.save(row);
        projectMemberRepository.deleteAll(projectMemberRepository.findByUserIdAndProjectTeamId(user.getId(), team.getId())
                .stream().filter(projectRow -> loses(projectRow, role)).toList());
        return row;
    }

    /** Whether taking this role in the team would remove project roles the user holds in its projects. */
    boolean dropsProjectRoles(Team team, User user, TeamRole role) {
        return projectMemberRepository.findByUserIdAndProjectTeamId(user.getId(), team.getId()).stream()
                .anyMatch(projectRow -> loses(projectRow, role));
    }

    // A project moved to another team: its PO and SH rows follow the rules against the new team's members.
    void normalise(Project project) {
        Map<Long, TeamRole> teamRoles = teamMemberRepository.findByTeamId(project.getTeam().getId()).stream()
                .collect(Collectors.toMap(row -> row.getUser().getId(), TeamMember::getRole));
        projectMemberRepository.deleteAll(projectMemberRepository.findByProjectId(project.getId()).stream()
                .filter(row -> teamRoles.containsKey(row.getUser().getId())
                        && loses(row, teamRoles.get(row.getUser().getId())))
                .toList());
    }

    private static boolean loses(ProjectMember row, TeamRole role) {
        return row.getRole() == STAKEHOLDER || (row.getRole() == PRODUCT_OWNER && role == TeamRole.TEAM_MEMBER);
    }
}
