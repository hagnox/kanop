// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.MemberDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

import static org.tbounsiar.kanop.api.model.ProjectRole.PRODUCT_OWNER;
import static org.tbounsiar.kanop.api.model.ProjectRole.SCRUM_MASTER;
import static org.tbounsiar.kanop.api.model.ProjectRole.STAKEHOLDER;
import static org.tbounsiar.kanop.api.model.ProjectRole.TEAM_MEMBER;

// Members of a project in the merged view: Product Owner and Stakeholder are project rows, Scrum Master
// and Team Member are rows of the project's team, so changing them affects every project of the team.
@Service
@RequiredArgsConstructor
public class ProjectMemberService {

    private static final List<Set<ProjectRole>> ALLOWED_ROLE_SETS = List.of(
            Set.of(PRODUCT_OWNER), Set.of(SCRUM_MASTER), Set.of(TEAM_MEMBER), Set.of(STAKEHOLDER),
            Set.of(PRODUCT_OWNER, SCRUM_MASTER));

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;
    private final AuditTrail auditTrail;
    private final TeamMemberships teamMemberships;
    private final MappedRows mappedRows;
    private final ProjectMembersView membersView;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<MemberDto> list(Long projectId) {
        return membersView.list(findProject(projectId));
    }

    // Role sets a user may hold in one project (D3).
    public static boolean isAllowedRoleSet(Set<ProjectRole> roles) {
        return roles != null && !roles.contains(null) && ALLOWED_ROLE_SETS.contains(roles);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public MemberDto setRoles(Long projectId, Long userId, Set<ProjectRole> requested) {
        Project project = findProject(projectId);
        if (requested == null || requested.isEmpty() || requested.contains(null)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_ROLE_SET);
        }
        Set<ProjectRole> roles = EnumSet.copyOf(requested);
        if (!isAllowedRoleSet(roles)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_ROLE_SET);
        }
        if (roles.contains(STAKEHOLDER) && !project.isPrivateProject()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.STAKEHOLDER_ON_PUBLIC_PROJECT);
        }
        User user = userRepository.findById(userId)
                .filter(User::isActive)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
        if (project.getOwner().getId().equals(userId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.OWNER_NOT_REMOVABLE);
        }
        List<ProjectMember> existing = projectMemberRepository.findByProjectIdAndUserId(projectId, userId);
        Optional<TeamMember> teamRow = teamMemberRepository.findByTeamIdAndUserId(project.getTeam().getId(), userId);
        requireManual(existing, teamRow);
        // Rows of a mapping that no longer exists become manual once edited by hand.
        existing.forEach(row -> row.setSource(null));
        projectMemberRepository.deleteAll(existing.stream().filter(row -> !roles.contains(row.getRole())).toList());
        Set<ProjectRole> present = EnumSet.noneOf(ProjectRole.class);
        existing.forEach(row -> present.add(row.getRole()));
        Set<ProjectRole> before = EnumSet.copyOf(present);
        teamRow.ifPresent(row -> before.add(row.getRole().projectRole()));
        for (ProjectRole role : roles) {
            if (TeamRole.of(role) == null && !present.contains(role)) {
                ProjectMember member = new ProjectMember();
                member.setProject(project);
                member.setUser(user);
                member.setRole(role);
                projectMemberRepository.save(member);
            }
        }
        TeamRole teamRole = roles.stream().map(TeamRole::of).filter(Objects::nonNull).findFirst().orElse(null);
        if (teamRole != null) {
            teamMemberships.assign(project.getTeam(), user, teamRole);
        } else {
            teamRow.ifPresent(teamMemberRepository::delete);
        }
        if (!before.equals(roles)) {
            auditTrail.record(AuditAction.PROJECT_MEMBER_SET, AuditTarget.project(project),
                    user.getUsername() + ": " + roles.stream().map(Enum::name).sorted().toList());
        }
        return new MemberDto(UserSummaryDto.of(user), roles, null, teamRole, false);
    }

    // Also drops the user's team row: leaving a project leaves its team, so every project of the team, with
    // the user's project roles in those projects.
    @PreAuthorize("@security.visible(#projectId) and (@security.smWritable(#projectId) or @security.isSelf(#userId))")
    @Transactional
    public void remove(Long projectId, Long userId) {
        Project project = findProject(projectId);
        if (project.getOwner().getId().equals(userId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.OWNER_NOT_REMOVABLE);
        }
        List<ProjectMember> rows = projectMemberRepository.findByProjectIdAndUserId(projectId, userId);
        Optional<TeamMember> teamRow = teamMemberRepository.findByTeamIdAndUserId(project.getTeam().getId(), userId);
        if (rows.isEmpty() && teamRow.isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.MEMBER_NOT_FOUND);
        }
        requireManual(rows, teamRow);
        String username = userRepository.findById(userId).map(User::getUsername).orElse(null);
        projectMemberRepository.deleteAll(rows);
        teamRow.ifPresent(row -> teamMemberships.remove(project.getTeam(), row));
        auditTrail.record(AuditAction.PROJECT_MEMBER_REMOVED, AuditTarget.project(project), username);
    }

    private void requireManual(List<ProjectMember> rows, Optional<TeamMember> teamRow) {
        rows.forEach(row -> mappedRows.requireManual(row.getSource()));
        teamRow.ifPresent(row -> mappedRows.requireManual(row.getSource()));
    }

    private Project findProject(Long projectId) {
        return projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }
}
