// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.TeamDto;
import org.tbounsiar.kanop.api.dto.TeamProjectDto;
import org.tbounsiar.kanop.api.dto.TeamRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.config.security.ProjectSecurity;
import org.tbounsiar.kanop.config.security.TeamSecurity;

// Legacy team rules (TeamController, TeamService, ProjectService.changeTeam): the owner and Scrum Masters
// manage a team, only the owner deletes it, only an administrator changes its owner.
@Service
@RequiredArgsConstructor
public class TeamService {

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final TeamMemberships memberships;
    private final MappedRows mappedRows;
    private final TeamAssembler assembler;
    private final TeamSecurity teamSecurity;
    private final ProjectSecurity projectSecurity;
    private final AuditTrail auditTrail;

    // Administrators see every team, other users the teams they own or are Scrum Master of.
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<TeamDto> list() {
        List<Team> teams = CurrentUser.get().map(KanopPrincipal::admin).orElse(false)
                ? teamRepository.findAllSorted()
                : teamRepository.findManagedBy(CurrentUser.id());
        TokenLimits limits = TokenLimits.current();
        if (!limits.projectLimited()) {
            return assembler.toDtos(teams);
        }
        // A token limited to some projects sees the teams of those projects only, in the reduced view.
        List<Project> allowed = teams.isEmpty() ? List.of()
                : projectRepository.findByTeamIdIn(teams.stream().map(Team::getId).toList()).stream()
                        .filter(project -> limits.allows(project.getId()))
                        .toList();
        return teams.stream()
                .map(team -> assembler.reduced(team, allowed.stream()
                        .filter(project -> project.getTeam().getId().equals(team.getId()))
                        .map(TeamProjectDto::of)
                        .toList()))
                .filter(team -> !team.projects().isEmpty())
                .toList();
    }

    @PreAuthorize("@teamSecurity.visible(#id) and @teamSecurity.isManager(#id)")
    @Transactional(readOnly = true)
    public TeamDto get(Long id) {
        return assembler.toDto(find(id));
    }

    // Anyone who reads the project reads its team (legacy: stakeholder or in project). Readers outside the
    // team (Product Owners, stakeholders, visitors of a public project) get a reduced view: no members, no
    // velocity (it is computed over projects they may not see) and only the projects they can read.
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public TeamDto getOfProject(Long projectId) {
        Team team = findProject(projectId).getTeam();
        if (teamSecurity.isMember(team.getId()) && !TokenLimits.current().projectLimited()) {
            return assembler.toDto(team);
        }
        List<TeamProjectDto> readable = projectRepository.findByTeamIdIn(List.of(team.getId())).stream()
                .filter(project -> projectSecurity.canRead(project.getId()))
                .map(TeamProjectDto::of)
                .toList();
        return assembler.reduced(team, readable);
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public TeamDto create(TeamRequest request) {
        TokenLimits.current().requireAllProjects();
        return assembler.toDto(memberships.create(request.name(), request.description(),
                userRepository.getReferenceById(CurrentUser.id())));
    }

    @PreAuthorize("@teamSecurity.visible(#id) and @teamSecurity.isManager(#id)")
    @Transactional
    public TeamDto update(Long id, TeamRequest request) {
        Team team = find(id);
        memberships.rename(team, request.name(), request.description());
        return assembler.toDto(team);
    }

    @PreAuthorize("@teamSecurity.visible(#id) and @teamSecurity.isOwner(#id)")
    @Transactional
    public void delete(Long id) {
        Team team = find(id);
        if (projectRepository.existsByTeamId(id)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TEAM_HAS_PROJECTS,
                    "Move or delete the projects of the team first");
        }
        teamRepository.delete(team);
    }

    // Adds the user to the team or changes their role; applies to every project of the team.
    @PreAuthorize("@teamSecurity.visible(#id) and @teamSecurity.isManager(#id)")
    @Transactional
    public TeamDto setMemberRole(Long id, Long userId, TeamRole role) {
        Team team = find(id);
        User user = activeUser(userId);
        if (team.getOwner().getId().equals(userId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.OWNER_NOT_REMOVABLE,
                    "The team owner stays Scrum Master");
        }
        Optional<TeamMember> current = teamMemberRepository.findByTeamIdAndUserId(id, userId);
        current.ifPresent(row -> mappedRows.requireManual(row.getSource()));
        TeamRole before = current.map(TeamMember::getRole).orElse(null);
        memberships.assign(team, user, role);
        if (before != role) {
            auditTrail.record(AuditAction.TEAM_MEMBER_SET, AuditTarget.team(team), user.getUsername() + ": " + role);
        }
        return assembler.toDto(team);
    }

    // Removing oneself is leaving the team, and so every project of the team, project roles included.
    @PreAuthorize("@teamSecurity.visible(#id) and (@teamSecurity.isManager(#id) or @security.isSelf(#userId))")
    @Transactional
    public void removeMember(Long id, Long userId) {
        TokenLimits.current().requireAllProjects();
        Team team = find(id);
        if (team.getOwner().getId().equals(userId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.OWNER_NOT_REMOVABLE);
        }
        TeamMember row = teamMemberRepository.findByTeamIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.MEMBER_NOT_FOUND));
        String username = row.getUser().getUsername();
        memberships.remove(team, row);
        auditTrail.record(AuditAction.TEAM_MEMBER_REMOVED, AuditTarget.team(team), username);
    }

    // The new owner becomes Scrum Master and, through the team, owner of every project of the team.
    @PreAuthorize("@teamSecurity.visible(#id) and @security.isAdmin()")
    @Transactional
    public TeamDto changeOwner(Long id, Long userId) {
        Team team = find(id);
        User user = activeUser(userId);
        teamMemberRepository.findByTeamIdAndUserId(id, userId)
                .ifPresent(row -> mappedRows.requireManual(row.getSource()));
        team.setOwner(user);
        memberships.assign(team, user, TeamRole.SCRUM_MASTER);
        auditTrail.record(AuditAction.TEAM_OWNER_CHANGED, AuditTarget.team(team), user.getUsername());
        return assembler.toDto(team);
    }

    // Scrum Master of the project and owner of both teams. Stories and tasks are untouched; the members of
    // the previous team lose their access to the project.
    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId) and @security.isOwner(#projectId)"
            + " and @teamSecurity.visible(#teamId) and @teamSecurity.isOwner(#teamId)")
    @Transactional
    public TeamDto changeProjectTeam(Long projectId, Long teamId) {
        Project project = findProject(projectId);
        Team team = find(teamId);
        if (!project.getTeam().getId().equals(teamId)) {
            project.setTeam(team);
            projectRepository.saveAndFlush(project);
            memberships.normalise(project);
        }
        return assembler.toDto(team);
    }

    private User activeUser(Long userId) {
        return userRepository.findById(userId)
                .filter(User::isActive)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
    }

    private Team find(Long id) {
        return teamRepository.findById(id)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TEAM_NOT_FOUND));
    }

    private Project findProject(Long projectId) {
        return projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }
}
