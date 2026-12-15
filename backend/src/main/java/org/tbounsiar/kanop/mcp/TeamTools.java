// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ProjectTeamRequest;
import org.tbounsiar.kanop.api.dto.TeamDto;
import org.tbounsiar.kanop.api.dto.TeamMemberRoleRequest;
import org.tbounsiar.kanop.api.dto.TeamOwnerRequest;
import org.tbounsiar.kanop.api.dto.TeamRequest;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.service.TeamService;
import org.tbounsiar.kanop.auth.CurrentUser;

@Component
@RequiredArgsConstructor
public class TeamTools {

    private final ToolSupport support;
    private final TeamService teams;

    @McpTool(name = "list_teams", description = "List the teams the current user owns or is Scrum Master of (every team for an administrator), with their projects, members and velocity.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listTeams() {
        return support.call(teams::list);
    }

    @McpTool(name = "get_team", description = "Get a team by id (owner or Scrum Master): projects, members with their team role (SCRUM_MASTER or TEAM_MEMBER) and velocity (average of the last 3 closed sprints of its projects). Anyone reading a project reads its team with get_project_team.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getTeam(
            @McpToolParam(description = "Numeric id of the team") Long teamId) {
        return support.call(() -> teams.get(teamId));
    }

    @McpTool(name = "get_project_team", description = "Get the team of a project, for anyone who can read the project. Readers outside the team (Product Owners, stakeholders, visitors of a public project) get a reduced view: no members, no velocity, only the projects they can read.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getProjectTeam(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> teams.getOfProject(projectId));
    }

    @McpTool(name = "create_team", description = "Create a team; the current user becomes its owner and Scrum Master. Team names are unique (case-insensitive).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createTeam(
            @McpToolParam(description = "Team name, up to 255 characters") String name,
            @McpToolParam(description = "Description, up to 1000 characters", required = false) String description) {
        return support.call(() -> teams.create(support.validated(new TeamRequest(name, description))));
    }

    @McpTool(name = "update_team", description = "Rename a team or change its description (owner or Scrum Master); omitted fields are kept, an empty description clears it.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateTeam(
            @McpToolParam(description = "Numeric id of the team") Long teamId,
            @McpToolParam(description = "New name", required = false) String name,
            @McpToolParam(description = "New description; empty string clears it", required = false) String description) {
        return support.call(() -> {
            TeamDto current = teams.get(teamId);
            return teams.update(teamId, support.validated(new TeamRequest(ToolSupport.keep(name, current.name()),
                    ToolSupport.text(description, current.description()))));
        });
    }

    @McpTool(name = "delete_team", description = "Destructive: delete a team (owner only). Refused while the team still has projects: move them with change_project_team first.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteTeam(
            @McpToolParam(description = "Numeric id of the team") Long teamId) {
        return support.run(() -> teams.delete(teamId));
    }

    @McpTool(name = "set_team_member_role", description = "Add a user to a team or change their team role, SCRUM_MASTER or TEAM_MEMBER (owner or Scrum Master). Applies to every project of the team: a Product Owner who becomes a plain TEAM_MEMBER loses Product Owner, a stakeholder joining the team loses Stakeholder.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object setTeamMemberRole(
            @McpToolParam(description = "Numeric id of the team") Long teamId,
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "SCRUM_MASTER or TEAM_MEMBER") TeamRole role) {
        return support.call(() -> teams.setMemberRole(teamId, userId,
                support.validated(new TeamMemberRoleRequest(role)).role()));
    }

    @McpTool(name = "remove_team_member", description = "Destructive: remove a user from a team (owner or Scrum Master), which removes them from every project of the team. The owner cannot be removed.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object removeTeamMember(
            @McpToolParam(description = "Numeric id of the team") Long teamId,
            @McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.run(() -> teams.removeMember(teamId, userId));
    }

    @McpTool(name = "leave_team", description = "Destructive: the current user leaves a team, and so every project of the team. The owner cannot leave.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object leaveTeam(
            @McpToolParam(description = "Numeric id of the team") Long teamId) {
        return support.run(() -> teams.removeMember(teamId, CurrentUser.id()));
    }

    @McpTool(name = "change_project_team", description = "Move a project to another team (Scrum Master of the project who owns both teams). The members of the previous team lose their access to the project; stories and tasks are kept. Returns the new team.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object changeProjectTeam(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the new team") Long teamId) {
        return support.call(() -> teams.changeProjectTeam(projectId,
                support.validated(new ProjectTeamRequest(teamId)).teamId()));
    }

    @McpTool(name = "change_team_owner", description = "Administrators only. Give a team to another user, who becomes its Scrum Master and the owner of every project of the team.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object changeTeamOwner(
            @McpToolParam(description = "Numeric id of the team") Long teamId,
            @McpToolParam(description = "Numeric id of the new owner") Long userId) {
        return support.call(() -> teams.changeOwner(teamId, support.validated(new TeamOwnerRequest(userId)).userId()));
    }
}
