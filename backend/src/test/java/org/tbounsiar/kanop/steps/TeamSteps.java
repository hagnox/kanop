// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class TeamSteps {

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final UserRepository userRepository;

    @Given("the team {string} exists with owner {string}")
    public void teamExists(String name, String owner) {
        Team team = new Team();
        team.setName(name);
        team.setOwner(user(owner));
        teamRepository.save(team);
        addRow(team, user(owner), TeamRole.SCRUM_MASTER);
    }

    @Given("{string} is {word} of team {string}")
    public void member(String username, String role, String name) {
        addRow(team(name), user(username), TeamRole.valueOf(role));
    }

    @Given("the project {string} belongs to the team {string}")
    public void belongs(String key, String name) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        project.setTeam(team(name));
        projectRepository.save(project);
    }

    @Then("{string} has the team role {word} in the team {string}")
    public void hasTeamRole(String username, String role, String name) {
        assertThat(row(username, name).map(TeamMember::getRole)).contains(TeamRole.valueOf(role));
    }

    @Then("{string} is not in the team {string}")
    public void notInTeam(String username, String name) {
        assertThat(row(username, name)).isEmpty();
    }

    @Then("{string} has the project role {word} in project {string}")
    public void hasProjectRole(String username, String role, String key) {
        assertThat(projectRoles(username, key)).contains(ProjectRole.valueOf(role));
    }

    @Then("{string} has no project role in project {string}")
    public void noProjectRole(String username, String key) {
        assertThat(projectRoles(username, key)).isEmpty();
    }

    @Then("the project {string} belongs to the team {string} owned by {string}")
    public void projectTeam(String key, String name, String owner) {
        Team team = team(name);
        assertThat(projectRepository.findByPkey(key).orElseThrow().getTeam().getId()).isEqualTo(team.getId());
        assertThat(team.getOwner().getUsername()).isEqualTo(owner);
    }

    private List<ProjectRole> projectRoles(String username, String key) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        return projectMemberRepository.findByProjectIdAndUserId(project.getId(), user(username).getId()).stream()
                .map(ProjectMember::getRole).toList();
    }

    private Optional<TeamMember> row(String username, String name) {
        return teamMemberRepository.findByTeamIdAndUserId(team(name).getId(), user(username).getId());
    }

    private void addRow(Team team, User user, TeamRole role) {
        TeamMember row = teamMemberRepository.findByTeamIdAndUserId(team.getId(), user.getId())
                .orElseGet(TeamMember::new);
        row.setTeam(team);
        row.setUser(user);
        row.setRole(role);
        teamMemberRepository.save(row);
    }

    private Team team(String name) {
        return teamRepository.findAllSorted().stream().filter(team -> team.getName().equals(name)).findFirst()
                .orElseThrow();
    }

    private User user(String username) {
        return userRepository.findByUsername(username).orElseThrow();
    }
}
