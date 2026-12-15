// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CreateProjectRequest;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.ProjectSummaryDto;
import org.tbounsiar.kanop.api.dto.UpdateProjectRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.ProjectMemberships.Membership;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.config.ProjectsProperties;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

@Service
@RequiredArgsConstructor
public class ProjectService {

    public enum Scope {
        MINE, PUBLIC
    }

    private final ProjectRepository projectRepository;
    private final DocSpaceRepository spaceRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final UserRepository userRepository;
    private final TeamRepository teamRepository;
    private final ProjectMemberships memberships;
    private final TeamMemberships teamMemberships;
    private final ProjectSecurity security;
    private final ProjectApps projectApps;
    private final NotesTemplateService notesTemplates;
    private final ProjectsProperties properties;

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<ProjectSummaryDto> list(Scope scope) {
        Long userId = CurrentUser.id();
        List<Project> projects = scope == Scope.PUBLIC
                ? projectRepository.findPublicNotMember(userId)
                : projectRepository.findMine(userId);
        Map<Long, Set<ProjectRole>> rolesByProject = memberships.rolesIn(userId, projects);
        TokenLimits limits = TokenLimits.current();
        return projects.stream()
                .filter(project -> limits.allows(project.getId()))
                .map(project -> ProjectSummaryDto.of(project,
                        rolesByProject.getOrDefault(project.getId(), EnumSet.noneOf(ProjectRole.class))))
                .toList();
    }

    // An existing team must be owned by the caller (admin passes); without one, a new team
    // named after the project is created with the caller as owner. The project owner is the team owner.
    @PreAuthorize("isAuthenticated() and (#request.teamId() == null"
            + " or (@teamSecurity.visible(#request.teamId()) and @teamSecurity.isOwner(#request.teamId())))")
    @Transactional
    public ProjectDto create(CreateProjectRequest request) {
        TokenLimits.current().requireAllProjects();
        requireCreationAllowed();
        if (keyTaken(request.pkey())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROJECT_KEY_TAKEN);
        }
        Project project = new Project();
        project.setPkey(request.pkey());
        project.setName(request.name().trim());
        project.setDescription(request.description());
        project.setStartDate(request.startDate());
        project.setPrivateProject(request.privateProject());
        project.setPlanningPoker(request.planningPoker() == null
                ? PlanningPokerType.FIBONACCI : request.planningPoker());
        project.setType(request.type() == null ? ProjectType.SCRUM : request.type());
        project.setTeam(request.teamId() == null ? newTeam(project)
                : teamRepository.findById(request.teamId()).orElseThrow());
        try {
            projectRepository.saveAndFlush(project);
        } catch (DataIntegrityViolationException exception) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROJECT_KEY_TAKEN);
        }
        notesTemplates.addDefaults(project);
        return toDto(project);
    }

    void requireCreationAllowed() {
        if (!properties.creationEnabled() && !CurrentUser.require().admin()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.PROJECT_CREATION_DISABLED);
        }
    }

    // Page references (<KEY>-D<uid>) need project and documentation space keys to be distinct.
    boolean keyTaken(String pkey) {
        return projectRepository.existsByPkey(pkey) || spaceRepository.existsByPkey(pkey);
    }

    // Unknown and invisible keys give the same error, so a key cannot be probed.
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public Long idOf(String pkey) {
        return projectRepository.findByPkey(pkey).map(Project::getId).filter(security::visible)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }

    @PreAuthorize("@security.visible(#id)")
    @Transactional(readOnly = true)
    public ProjectDto get(Long id) {
        return toDto(find(id));
    }

    // Opening a private project to every signed-in user, or closing it, is the owner's decision (team owner,
    // admin passes); the other Scrum Masters edit the rest of the settings.
    @PreAuthorize("@security.visible(#id) and @security.smWritable(#id)")
    @Transactional
    public ProjectDto update(Long id, UpdateProjectRequest request) {
        Project project = find(id);
        if (request.privateProject() != project.isPrivateProject() && !security.isOwner(id)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "Only the owner of the project can change its visibility");
        }
        project.setName(request.name().trim());
        project.setDescription(request.description());
        project.setStartDate(request.startDate());
        project.setPlanningPoker(request.planningPoker());
        if (request.type() != null) {
            project.setType(request.type());
        }
        // Legacy rule: a public project is read by everyone as a stakeholder, so the stakeholder rows go.
        if (!request.privateProject()) {
            projectMemberRepository.deleteAll(
                    projectMemberRepository.findByProjectIdAndRole(id, ProjectRole.STAKEHOLDER));
        }
        project.setPrivateProject(request.privateProject());
        return toDto(project);
    }

    @PreAuthorize("@security.visible(#id) and @security.isOwner(#id)")
    @Transactional
    public void delete(Long id) {
        projectRepository.delete(find(id));
    }

    @PreAuthorize("@security.visible(#id) and @security.smWritable(#id)")
    @Transactional
    public ProjectDto archive(Long id) {
        Project project = find(id);
        project.setArchived(true);
        return toDto(project);
    }

    @PreAuthorize("@security.visible(#id) and @security.isAdmin()")
    @Transactional
    public ProjectDto unarchive(Long id) {
        Project project = find(id);
        project.setArchived(false);
        return toDto(project);
    }

    private Project find(Long id) {
        return projectRepository.findById(id)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
    }

    private Team newTeam(Project project) {
        return teamMemberships.createFor(project, userRepository.getReferenceById(CurrentUser.id()));
    }

    private ProjectDto toDto(Project project) {
        Membership membership = memberships.of(project.getId(), CurrentUser.id());
        return ProjectDto.of(project, membership.roles(), membership.owner(), projectApps.enabled(project.getId()));
    }
}
