// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.service.ProjectMemberships;
import org.tbounsiar.kanop.api.service.ProjectMemberships.Membership;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;

import static org.tbounsiar.kanop.api.model.ProjectRole.PRODUCT_OWNER;
import static org.tbounsiar.kanop.api.model.ProjectRole.SCRUM_MASTER;
import static org.tbounsiar.kanop.api.model.ProjectRole.TEAM_MEMBER;

@Component("security")
@RequiredArgsConstructor
public class ProjectSecurity {

    private final ProjectRepository projectRepository;
    private final ProjectMemberships memberships;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final CommentRepository commentRepository;

    public boolean canRead(Long projectId) {
        return check(projectId, false, null, true);
    }

    // Same rule as canRead, for a user other than the caller (notification recipients checked at send time).
    public boolean canRead(User user, Long projectId) {
        return user.isEnabled() && check(user.getId(), user.isAdmin(), projectId, false, null, true);
    }

    public boolean isMember(Long projectId) {
        return check(projectId, false, Set.of(PRODUCT_OWNER, SCRUM_MASTER, TEAM_MEMBER, ProjectRole.STAKEHOLDER), false);
    }

    // Product Owner, Scrum Master and developers: stakeholders are not part of it.
    public boolean inScrumTeam(Long projectId) {
        return check(projectId, false, Set.of(PRODUCT_OWNER, SCRUM_MASTER, TEAM_MEMBER), false);
    }

    public boolean inTeam(Long projectId) {
        return check(projectId, false, Set.of(SCRUM_MASTER, TEAM_MEMBER), false);
    }

    // Membership with one of the merged roles (admin passes; the team owner holds PO and SM).
    public boolean hasAnyRole(Long projectId, Set<ProjectRole> roles) {
        return check(projectId, false, roles, false);
    }

    public boolean isProductOwner(Long projectId) {
        return check(projectId, false, Set.of(PRODUCT_OWNER), false);
    }

    public boolean isScrumMaster(Long projectId) {
        return check(projectId, false, Set.of(SCRUM_MASTER), false);
    }

    public boolean isPoOrSm(Long projectId) {
        return check(projectId, false, Set.of(PRODUCT_OWNER, SCRUM_MASTER), false);
    }

    public boolean poWritable(Long projectId) {
        return check(projectId, true, Set.of(PRODUCT_OWNER), false);
    }

    public boolean poOrSmWritable(Long projectId) {
        return check(projectId, true, Set.of(PRODUCT_OWNER, SCRUM_MASTER), false);
    }

    public boolean teamWritable(Long projectId) {
        return check(projectId, true, Set.of(SCRUM_MASTER, TEAM_MEMBER), false);
    }

    public boolean projectWritable(Long projectId) {
        return check(projectId, true, Set.of(PRODUCT_OWNER, SCRUM_MASTER, TEAM_MEMBER), false);
    }

    public boolean memberWritable(Long projectId) {
        return check(projectId, true,
                Set.of(PRODUCT_OWNER, SCRUM_MASTER, TEAM_MEMBER, ProjectRole.STAKEHOLDER), false);
    }

    public boolean isStoryCreator(Long projectId, Long storyId) {
        return storyCreator(projectId, storyId, null);
    }

    public boolean canEditStory(Long projectId, Long storyId) {
        return poWritable(projectId) || storyCreator(projectId, storyId, StoryState.SUGGESTED);
    }

    public boolean canDeleteStory(Long projectId, Long storyId) {
        return poWritable(projectId) || isStoryCreator(projectId, storyId);
    }

    public boolean canChangeTaskState(Long projectId, Long taskId) {
        return projectWritable(projectId) && taskActor(projectId, taskId, false);
    }

    public boolean canDeleteTask(Long projectId, Long taskId) {
        return projectWritable(projectId) && taskActor(projectId, taskId, true);
    }

    public boolean isTaskResponsible(Long projectId, Long taskId) {
        return projectWritable(projectId) && taskResponsible(projectId, taskId);
    }

    public boolean mayChangeTaskState(Long projectId, Task task) {
        return projectWritable(projectId) && actsOnTask(projectId, task, false);
    }

    public boolean mayDeleteTask(Long projectId, Task task) {
        return projectWritable(projectId) && actsOnTask(projectId, task, true);
    }

    public boolean mayReleaseTask(Long projectId, Task task) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        return projectWritable(projectId) && principal != null && task.getResponsible() != null
                && (principal.admin() || poOrSmWritable(projectId)
                || task.getResponsible().getId().equals(principal.id()));
    }

    public CommentRights commentRights(Long projectId) {
        Long userId = CurrentUser.get().map(KanopPrincipal::id).orElse(null);
        return new CommentRights(userId, memberWritable(projectId), poOrSmWritable(projectId));
    }

    public boolean canEditComment(Long projectId, Long commentId) {
        Comment comment = findComment(projectId, commentId);
        return comment == null || mayEditComment(projectId, comment);
    }

    public boolean canDeleteComment(Long projectId, Long commentId) {
        Comment comment = findComment(projectId, commentId);
        return comment == null || mayDeleteComment(projectId, comment);
    }

    public boolean mayEditComment(Long projectId, Comment comment) {
        return commentRights(projectId).canEdit(comment);
    }

    public boolean mayDeleteComment(Long projectId, Comment comment) {
        return commentRights(projectId).canDelete(comment);
    }

    // As a member or a reader of a public project, without the administrator's bypass: what a token limited to
    // projects may reach, since such a token acts without the administrator role.
    public boolean canReadWithoutAdmin(Long projectId) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        return principal != null && check(principal.id(), false, projectId, false, null, true);
    }

    public boolean visible(Long projectId) {
        if (!canRead(projectId)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND);
        }
        return true;
    }

    public boolean smWritable(Long projectId) {
        return check(projectId, true, Set.of(SCRUM_MASTER), false);
    }

    // Owner of the project's team (admin passes).
    public boolean isOwner(Long projectId) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        if (principal == null || projectId == null || !TokenLimits.current().allows(projectId)) {
            return false;
        }
        return principal.admin() || (projectRepository.existsById(projectId)
                && memberships.of(projectId, principal.id()).owner());
    }

    public boolean isAdmin() {
        return CurrentUser.get().map(KanopPrincipal::admin).orElse(false);
    }

    public boolean isSelf(Long userId) {
        return CurrentUser.get().map(principal -> principal.id().equals(userId)).orElse(false);
    }

    public boolean canEdit(Long projectId, String scope) {
        return switch (scope) {
            case "PO" -> poWritable(projectId);
            case "SM" -> check(projectId, true, Set.of(SCRUM_MASTER), false);
            case "PO_SM" -> poOrSmWritable(projectId);
            case "TEAM" -> teamWritable(projectId);
            case "PROJECT" -> projectWritable(projectId);
            default -> false;
        };
    }

    private Comment findComment(Long projectId, Long commentId) {
        return commentId == null ? null : commentRepository.findByIdAndProjectId(commentId, projectId).orElse(null);
    }

    private boolean taskActor(Long projectId, Long taskId, boolean deletion) {
        Task task = taskId == null ? null : taskRepository.findByIdAndProjectId(taskId, projectId).orElse(null);
        return task == null || actsOnTask(projectId, task, deletion);
    }

    private boolean taskResponsible(Long projectId, Long taskId) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        if (principal == null || taskId == null) {
            return false;
        }
        return principal.admin() || taskRepository.findByIdAndProjectId(taskId, projectId).isEmpty()
                || taskRepository.existsByIdAndProjectIdAndResponsibleId(taskId, projectId, principal.id());
    }

    private boolean actsOnTask(Long projectId, Task task, boolean deletion) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        if (principal == null) {
            return false;
        }
        if (poOrSmWritable(projectId)) {
            return true;
        }
        if (deletion && task.getState() == TaskState.DONE) {
            return false;
        }
        Long taskId = task.getId();
        if (taskRepository.existsByIdAndProjectIdAndResponsibleId(taskId, projectId, principal.id())
                || taskRepository.existsByIdAndProjectIdAndCreatorId(taskId, projectId, principal.id())) {
            return true;
        }
        return !deletion && taskRepository.existsByIdAndProjectIdAndResponsibleIsNull(taskId, projectId)
                && inTeam(projectId);
    }

    private boolean storyCreator(Long projectId, Long storyId, StoryState state) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        if (principal == null || storyId == null || !memberWritable(projectId)) {
            return false;
        }
        return state == null
                ? storyRepository.existsByIdAndProjectIdAndCreatorId(storyId, projectId, principal.id())
                : storyRepository.existsByIdAndProjectIdAndCreatorIdAndState(storyId, projectId, principal.id(), state);
    }

    private boolean check(Long projectId, boolean requireWritable, Set<ProjectRole> allowedRoles,
                          boolean publicReadable) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        return principal != null && TokenLimits.current().allows(projectId)
                && check(principal.id(), principal.admin(), projectId, requireWritable, allowedRoles, publicReadable);
    }

    private boolean check(Long userId, boolean admin, Long projectId, boolean requireWritable,
                          Set<ProjectRole> allowedRoles, boolean publicReadable) {
        if (projectId == null) {
            return false;
        }
        if (admin) {
            return true;
        }
        Project project = projectRepository.findById(projectId).orElse(null);
        if (project == null) {
            return false;
        }
        if (requireWritable && project.isArchived()) {
            return false;
        }
        Membership membership = memberships.of(projectId, userId);
        if (allowedRoles == null) {
            return membership.member() || (publicReadable && !project.isPrivateProject());
        }
        return membership.roles().stream().anyMatch(allowedRoles::contains);
    }
}
