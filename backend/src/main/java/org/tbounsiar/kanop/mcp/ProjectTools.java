// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.tbounsiar.kanop.api.dto.CreateProjectRequest;
import org.tbounsiar.kanop.api.dto.MemberDto;
import org.tbounsiar.kanop.api.dto.ProjectDto;
import org.tbounsiar.kanop.api.dto.ProjectPreferencesRequest;
import org.tbounsiar.kanop.api.dto.ProjectSummaryDto;
import org.tbounsiar.kanop.api.dto.UpdateMemberRolesRequest;
import org.tbounsiar.kanop.api.dto.UpdateProjectRequest;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.ProjectType;
import org.tbounsiar.kanop.api.service.ProjectMemberService;
import org.tbounsiar.kanop.api.service.ProjectPreferencesService;
import org.tbounsiar.kanop.api.service.ProjectService;
import org.tbounsiar.kanop.api.service.SampleProjectService;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ProjectTools {

    private final ToolSupport support;
    private final ProjectService projects;
    private final ProjectMemberService members;
    private final ProjectPreferencesService preferences;
    private final SampleProjectService sampleProjects;

    @McpTool(name = "list_projects", description = "List the projects visible to the current user. Scope mine (default) returns the projects the user belongs to, public returns the public projects.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listProjects(
            @McpToolParam(description = "mine or public", required = false) String scope) {
        return support.call(() -> projects.list(support.projectScope(scope)));
    }

    @McpTool(name = "get_project", description = "Get one project by id, with its settings and counters.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getProject(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> projects.get(projectId));
    }

    @McpTool(name = "create_project", description = "Create a project. With teamId the project joins that existing team, which the current user must own; without it a new team named after the project is created with the current user as owner and Scrum Master. The team owner is the project owner (Product Owner and Scrum Master). The key must be 1 to 10 uppercase letters or digits with at least one letter.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createProject(
            @McpToolParam(description = "Project key, 1 to 10 uppercase letters or digits with at least one letter") String pkey,
            @McpToolParam(description = "Project name, up to 200 characters") String name,
            @McpToolParam(description = "Description", required = false) String description,
            @McpToolParam(description = "Start date (yyyy-MM-dd)") LocalDate startDate,
            @McpToolParam(description = "True for a private project") Boolean privateProject,
            @McpToolParam(description = "Planning poker scale, Fibonacci by default", required = false) PlanningPokerType planningPoker,
            @McpToolParam(description = "Project type: SCRUM (releases, sprints, task board; default) or KANBAN (continuous flow on a Kanban board, no sprints)", required = false) ProjectType type,
            @McpToolParam(description = "Numeric id of an existing team owned by the current user; omit to create a new team", required = false) Long teamId) {
        return support.call(() -> projects.create(support.validated(new CreateProjectRequest(pkey, name, description, startDate, privateProject, planningPoker, type, teamId))));
    }

    @McpTool(name = "create_sample_project", description = "Create a sample project to discover Kanop: Peetic, a dating site for pets, owned by the current user (Product Owner and Scrum Master, in a new team). Its texts are in the user's language (English or French): two releases, four features, two actors, stories in every state, sprint 1 closed with its goal and retrospective, sprint 2 in progress with tasks in every state, acceptance tests. Its name and key are free ones, such as \"Peetic alice\" and PETALICE.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createSampleProject() {
        return support.call(sampleProjects::create);
    }

    @McpTool(name = "get_project_preferences", description = "Get the preferences of a project (project members): noEstimation (accepting a story estimates it at 1 point), autoDoneStory (a story is done when its last task is done), assignOnCreateTask (a new task goes to its creator), assignOnBeginTask (a task started without responsible goes to the member who starts it), urgentTaskLimit (urgent tasks in progress at once in a sprint, 0 = no limit), sprintDurationDays (proposed when generating sprints), timeZone (null = the server's) and effectiveTimeZone (zone of the reports), displayUrgentTasks and displayRecurrentTasks (rows of the task board).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getProjectPreferences(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> preferences.get(projectId));
    }

    @McpTool(name = "update_project_preferences", description = "Partially update the preferences of a project (Product Owner or Scrum Master): only the given fields change. See get_project_preferences for their meaning.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateProjectPreferences(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Accepting a story estimates it at 1 point; omit to keep", required = false) Boolean noEstimation,
            @McpToolParam(description = "A story is done when its last task is done; omit to keep", required = false) Boolean autoDoneStory,
            @McpToolParam(description = "A new task goes to its creator; omit to keep", required = false) Boolean assignOnCreateTask,
            @McpToolParam(description = "A task started without responsible goes to the member who starts it; omit to keep", required = false) Boolean assignOnBeginTask,
            @McpToolParam(description = "Urgent tasks in progress at once in a sprint, 0 to 100, 0 = no limit; omit to keep", required = false) Integer urgentTaskLimit,
            @McpToolParam(description = "Sprint length in days proposed when generating sprints, 1 to 60; omit to keep", required = false) Integer sprintDurationDays,
            @McpToolParam(description = "IANA time zone such as Europe/Paris, empty string for the server's; omit to keep", required = false) String timeZone,
            @McpToolParam(description = "Show the urgent tasks row of the task board; omit to keep", required = false) Boolean displayUrgentTasks,
            @McpToolParam(description = "Show the recurrent tasks row of the task board; omit to keep", required = false) Boolean displayRecurrentTasks) {
        return support.call(() -> preferences.update(projectId, support.validated(new ProjectPreferencesRequest(
                noEstimation, autoDoneStory, assignOnCreateTask, assignOnBeginTask, urgentTaskLimit,
                sprintDurationDays, timeZone, displayUrgentTasks, displayRecurrentTasks))));
    }

    @McpTool(name = "update_project", description = "Update the name, description, start date, visibility, planning poker type and project type (SCRUM or KANBAN) of a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateProject(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Project name, up to 200 characters") String name,
            @McpToolParam(description = "Description", required = false) String description,
            @McpToolParam(description = "Start date (yyyy-MM-dd)") LocalDate startDate,
            @McpToolParam(description = "True for a private project") Boolean privateProject,
            @McpToolParam(description = "Planning poker scale") PlanningPokerType planningPoker,
            @McpToolParam(description = "New project type, SCRUM or KANBAN; omit to keep the current one. Nothing is deleted when the type changes: the data of the other method is kept but hidden and rejected until the type is switched back", required = false) ProjectType type) {
        return support.call(() -> projects.update(projectId, support.validated(new UpdateProjectRequest(name, description, startDate, privateProject, planningPoker, type))));
    }

    @McpTool(name = "list_members", description = "List the members of a project with their roles: PRODUCT_OWNER and STAKEHOLDER are project roles, SCRUM_MASTER and TEAM_MEMBER come from the project's team (teamRole), owner marks the team owner (Product Owner and Scrum Master).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listMembers(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> members.list(projectId));
    }

    @McpTool(name = "set_member_roles", description = "Replace the roles of a user in a project (PRODUCT_OWNER, SCRUM_MASTER, TEAM_MEMBER, STAKEHOLDER); adds the user as a member if needed. PRODUCT_OWNER and STAKEHOLDER apply to this project only; SCRUM_MASTER and TEAM_MEMBER are written on the project's team and so affect every project of the team (a role set without them removes the user from the team).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object setMemberRoles(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "Complete set of roles to assign") Set<ProjectRole> roles) {
        return support.call(() -> members.setRoles(projectId, userId, support.validated(new UpdateMemberRolesRequest(roles)).roles()));
    }

    @McpTool(name = "remove_member", description = "Destructive: remove a user from a project and drop all of their roles, including their team role: the user also leaves every other project of the team.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object removeMember(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.run(() -> members.remove(projectId, userId));
    }

    @McpTool(name = "archive_project", description = "Archive a project, which makes it read-only.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object archiveProject(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> projects.archive(projectId));
    }

    @McpTool(name = "unarchive_project", description = "Administrators only. Unarchive a project, which makes it writable again.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object unarchiveProject(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> projects.unarchive(projectId));
    }

    @McpTool(name = "delete_project", description = "Destructive: delete a project for good with its releases, sprints, features, stories, tasks and history (project owner only). Archive it instead to keep it read-only.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteProject(
            @McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.run(() -> projects.delete(projectId));
    }
}
