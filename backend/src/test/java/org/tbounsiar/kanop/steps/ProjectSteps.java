// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

@RequiredArgsConstructor
public class ProjectSteps {

    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;

    @Given("a private project {string} owned by {string}")
    public void privateProject(String key, String owner) {
        createProject(key, owner, true);
    }

    @Given("a public project {string} owned by {string}")
    public void publicProject(String key, String owner) {
        createProject(key, owner, false);
    }

    @Given("the user {string} has the role {string} in the project {string}")
    public void addMember(String username, String role, String key) {
        addMemberRole(username, ProjectRole.valueOf(role), projectRepository.findByPkey(key).orElseThrow());
    }

    @Given("the project {string} exists with owner {string}")
    public void projectExists(String key, String owner) {
        createProject(key, owner, true);
    }

    @Given("the project {string} is public")
    public void makePublic(String key) {
        setPrivate(key, false);
    }

    @Given("the project {string} is private")
    public void makePrivate(String key) {
        setPrivate(key, true);
    }

    @Given("{string} is {word} of project {string}")
    public void isRoleOf(String username, String role, String key) {
        addMemberRole(username, ProjectRole.valueOf(role), projectRepository.findByPkey(key).orElseThrow());
    }

    @Given("{string} is {word} of project {string} through the mapping {string}")
    public void isMappedRoleOf(String username, String role, String key, String mapping) {
        addMemberRole(username, ProjectRole.valueOf(role), projectRepository.findByPkey(key).orElseThrow(), mapping);
    }

    @Given("{string} is {word} of {int} projects {string} owned by {string} through the mapping {string}")
    public void isMappedRoleOfMany(String username, String role, int count, String prefix, String owner,
                                   String mapping) {
        for (int i = 1; i <= count; i++) {
            Project project = createProject(prefix + i, owner, true);
            addMemberRole(username, ProjectRole.valueOf(role), project, mapping);
        }
    }

    @Given("{string} is no longer a member of project {string}")
    public void removeMember(String username, String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        projectMemberRepository.deleteAll(projectMemberRepository.findByProjectIdAndUserId(project.getId(), userId));
        teamMemberRepository.findByTeamIdAndUserId(project.getTeam().getId(), userId)
                .ifPresent(teamMemberRepository::delete);
    }

    @Given("the project {string} has no membership rows")
    public void noRows(String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        projectMemberRepository.deleteAll(projectMemberRepository.findByProjectId(project.getId()));
        teamMemberRepository.deleteAll(teamMemberRepository.findByTeamId(project.getTeam().getId()));
    }

    @Given("the project {string} is archived")
    public void archive(String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        project.setArchived(true);
        projectRepository.save(project);
    }

    @Given("the project {string} is of type {word}")
    public void setType(String key, String type) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        project.setType(ProjectType.valueOf(type));
        projectRepository.save(project);
    }

    private void setPrivate(String key, boolean privateProject) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        project.setPrivateProject(privateProject);
        projectRepository.save(project);
    }

    // One team per project, owned by the project owner who is also its Scrum Master (like a project
    // created through the API, or migrated by V26).
    private Project createProject(String key, String owner, boolean privateProject) {
        Team team = new Team();
        team.setName("Team " + key);
        team.setOwner(userRepository.findByUsername(owner).orElseThrow());
        teamRepository.save(team);
        Project project = new Project();
        project.setPkey(key);
        project.setName("Project " + key);
        project.setStartDate(LocalDate.now());
        project.setPrivateProject(privateProject);
        project.setTeam(team);
        projectRepository.save(project);
        addMemberRole(owner, ProjectRole.SCRUM_MASTER, project);
        addMemberRole(owner, ProjectRole.PRODUCT_OWNER, project);
        return project;
    }

    private void addMemberRole(String username, ProjectRole role, Project project) {
        addMemberRole(username, role, project, null);
    }

    // Scrum Master and Team Member are rows of the project's team (one per user: the last role wins).
    private void addMemberRole(String username, ProjectRole role, Project project, String source) {
        User user = userRepository.findByUsername(username).orElseThrow();
        TeamRole teamRole = TeamRole.of(role);
        if (teamRole != null) {
            TeamMember row = teamMemberRepository.findByTeamIdAndUserId(project.getTeam().getId(), user.getId())
                    .orElseGet(TeamMember::new);
            row.setTeam(project.getTeam());
            row.setUser(user);
            row.setRole(teamRole);
            row.setSource(source);
            teamMemberRepository.save(row);
            return;
        }
        ProjectMember member = new ProjectMember();
        member.setSource(source);
        member.setProject(project);
        member.setUser(user);
        member.setRole(role);
        projectMemberRepository.save(member);
    }
}
