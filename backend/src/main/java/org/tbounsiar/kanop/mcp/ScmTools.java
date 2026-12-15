// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.CreateBranchesRequest;
import org.tbounsiar.kanop.api.dto.LinkRepositoryRequest;
import org.tbounsiar.kanop.api.dto.ScmConnectionDto;
import org.tbounsiar.kanop.api.dto.ScmRulesRequest;
import org.tbounsiar.kanop.api.dto.ScmSettingsDto;
import org.tbounsiar.kanop.api.dto.ScmSettingsRequest;
import org.tbounsiar.kanop.api.dto.UpdateScmConnectionRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.service.DevLinkService;
import org.tbounsiar.kanop.api.service.ReleaseTagService;
import org.tbounsiar.kanop.api.service.ScmBranchService;
import org.tbounsiar.kanop.api.service.ScmConnectionService;
import org.tbounsiar.kanop.api.service.ScmRepositoryService;
import org.tbounsiar.kanop.api.service.ScmSettingsService;

// Forge secrets (API credential, webhook secret) never travel through a tool: there is no
// create_scm_connection, since the webhook secret is mandatory, and update_scm_connection keeps both
// secrets. Connections are created and their secrets changed in the UI or through the REST API.
@Component
@RequiredArgsConstructor
public class ScmTools {

    private final ToolSupport support;
    private final ScmConnectionService connections;
    private final ScmRepositoryService repositories;
    private final DevLinkService devLinks;
    private final ScmSettingsService settings;
    private final ScmBranchService branches;
    private final ReleaseTagService releaseTags;

    @McpTool(name = "list_repositories",
            description = "List the forge repositories (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud) linked to a project.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listRepositories(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> repositories.list(projectId));
    }

    @McpTool(name = "link_repository",
            description = "Link a forge repository to a project through one of its forge connections (Product Owner or Scrum Master). The repository is checked on the forge with the connection's stored credential.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = true))
    public Object linkRepository(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the forge connection (see list_scm_connections)") Long connectionId,
            @McpToolParam(description = "Repository path: GitHub, Gitea or Forgejo owner/name, Bitbucket Cloud workspace/repository, GitLab group/subgroup/name") String fullPath) {
        return support.call(() -> repositories.link(projectId,
                support.validated(new LinkRepositoryRequest(connectionId, fullPath))));
    }

    @McpTool(name = "unlink_repository",
            description = "Destructive: unlink a repository from a project (Product Owner or Scrum Master); its recorded commits, branches and merge/pull requests are deleted from Kanop. Nothing is deleted on the forge.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object unlinkRepository(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the linked repository (see list_repositories)") Long repositoryId) {
        return support.run(() -> repositories.unlink(projectId, repositoryId));
    }

    @McpTool(name = "start_issue_sync",
            description = "Turn on the issue sync of a linked GitHub, GitLab, Gitea or Forgejo repository (Product Owner or Scrum Master; needs the issue-sync app, APP_DISABLED otherwise). From then on, an issue opened on the forge becomes a sandbox story, an edited issue renames its story and rewrites its description, a closed issue completes it and a reopened one takes it back from done, each acting as the caller with the caller's rights; the other way, a story that becomes done closes its issue and a story taken back from done reopens it, with the connection's token. The forge webhook must send issue events. Already on, it stays with the user who turned it on. Returns the repository with issueSync {by, since}.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object startIssueSync(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the linked repository (see list_repositories)") Long repositoryId) {
        return support.call(() -> repositories.startIssueSync(projectId, repositoryId));
    }

    @McpTool(name = "stop_issue_sync",
            description = "Turn off the issue sync of a linked repository (Product Owner or Scrum Master): its issue events change no story any more. Stories and their issue links stay. Returns the repository with issueSync null.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object stopIssueSync(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the linked repository (see list_repositories)") Long repositoryId) {
        return support.call(() -> repositories.stopIssueSync(projectId, repositoryId));
    }

    @McpTool(name = "list_scm_connections",
            description = "List the forge connections (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud) of a project (Product Owner or Scrum Master), with their webhook URL. Secrets are never returned, only whether they are set.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listScmConnections(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> connections.list(projectId));
    }

    @McpTool(name = "get_scm_connection",
            description = "Get one forge connection of a project (Product Owner or Scrum Master). Secrets are never returned, only whether they are set.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getScmConnection(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the connection") Long connectionId) {
        return support.call(() -> connections.get(projectId, connectionId));
    }

    @McpTool(name = "update_scm_connection",
            description = "Destructive when the base URL changes: rename a forge connection or change its base URL (Product Owner or Scrum Master); omitted fields are kept, an empty base URL means the forge's public instance. A new scheme, host, port or path deletes the stored API credential and webhook secret (secretsCleared is true in the answer): they must be entered again in Kanop, never through a tool, and webhooks are refused until then. A rename keeps both.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object updateScmConnection(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the connection") Long connectionId,
            @McpToolParam(description = "Connection name; omit to keep", required = false) String name,
            @McpToolParam(description = "Base URL of a self-hosted forge; omit to keep, empty string for the public instance", required = false) String baseUrl) {
        return support.call(() -> {
            ScmConnectionDto current = connections.get(projectId, connectionId);
            return connections.update(projectId, connectionId, support.validated(new UpdateScmConnectionRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.text(baseUrl, current.baseUrl()), null, null)));
        });
    }

    @McpTool(name = "delete_scm_connection",
            description = "Destructive: delete a forge connection of a project with its linked repositories and their recorded development links (Product Owner or Scrum Master); webhooks pointing to it stop being accepted. Nothing is deleted on the forge.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteScmConnection(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the connection") Long connectionId) {
        return support.run(() -> connections.delete(projectId, connectionId));
    }

    @McpTool(name = "list_dev_links",
            description = "List the commits, branches and merge/pull requests referencing a story (including its tasks) or a task, newest first. Give exactly one of storyId and taskId. verified is false when the author is not matched to a project member: the link may come from an outside contributor. ci is the CI result of the commit (of the head commit for a review): {status FAILED|RUNNING|PENDING|CANCELLED|SUCCESS, the worst of its CI sources; url}, null when no CI reported.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listDevLinks(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story", required = false) Long storyId,
            @McpToolParam(description = "Numeric id of the task", required = false) Long taskId) {
        return support.call(() -> {
            if ((storyId == null) == (taskId == null)) {
                throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                        "Provide exactly one of storyId and taskId");
            }
            return storyId != null ? devLinks.forStory(projectId, storyId) : devLinks.forTask(projectId, taskId);
        });
    }

    @McpTool(name = "get_scm_settings",
            description = "Get the forge settings of a project (Product Owner or Scrum Master): reference prefix, story and task patterns, closing keywords, branch template, comment on reviews, release tag pattern.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getScmSettings(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> settings.get(projectId));
    }

    @McpTool(name = "update_scm_settings",
            description = "Partially update the forge settings of a project (Product Owner or Scrum Master): only the given fields change. An empty prefix means the project key. The branch template uses {ref}, {uid} and {slug}, e.g. feature/{ref}-{slug}. The release tag pattern has {version} once, e.g. v{version}: a tag v1.2.0 is linked to the release named 1.2.0.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateScmSettings(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Reference prefix; omit to keep, empty string for the project key", required = false) String prefix,
            @McpToolParam(description = "Story reference pattern with {prefix} and {uid}; omit to keep", required = false) String storyPattern,
            @McpToolParam(description = "Task reference pattern with {prefix} and {uid}; omit to keep", required = false) String taskPattern,
            @McpToolParam(description = "Closing keywords (complete list); omit to keep", required = false) List<String> closingKeywords,
            @McpToolParam(description = "Branch name template with {ref}, {uid}, {slug}; omit to keep", required = false) String branchTemplate,
            @McpToolParam(description = "Comment on a merge/pull request when it is first linked to a story; omit to keep", required = false) Boolean commentOnReviews,
            @McpToolParam(description = "Release tag pattern with {version} once, e.g. v{version}; omit to keep", required = false) String releaseTagPattern) {
        return support.call(() -> {
            ScmSettingsDto current = settings.get(projectId);
            return settings.update(projectId, support.validated(new ScmSettingsRequest(
                    ToolSupport.text(prefix, current.prefix()), ToolSupport.keep(storyPattern, current.storyPattern()),
                    ToolSupport.keep(taskPattern, current.taskPattern()),
                    ToolSupport.keep(closingKeywords, current.closingKeywords()), branchTemplate, commentOnReviews,
                    releaseTagPattern)));
        });
    }

    @McpTool(name = "list_git_tags",
            description = "List the Git tags linked to the releases of a project (project members), newest release first, or to one release. A tag whose name matches the release tag pattern (default v{version}) is linked to the release named after the version. Returns [{releaseId, releaseName, name, sha, url, repositoryPath, forge, taggedAt}].",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listGitTags(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of a release; omit for every release", required = false) Long releaseId) {
        return support.call(() -> releaseTags.list(projectId, releaseId));
    }

    @McpTool(name = "get_scm_rules",
            description = "Get the automatic transition rules of a project (Product Owner or Scrum Master), all off by default: startStoryOnBranch (a created branch starts its story; KANBAN projects only, a Scrum story starts with its sprint), closeTasksOnMerge (a merged review closes the tasks it references), closeTaskOnClosingCommit (a closing keyword before a task reference in a commit of the default branch closes the task), closeStoryOnMerge (a merged review completes the stories it references; Scrum: only when all their tasks are done).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getScmRules(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> settings.rules(projectId));
    }

    @McpTool(name = "update_scm_rules",
            description = "Turn automatic transition rules of a project on or off (Product Owner or Scrum Master): only the given rules change. Turning a rule on needs the forge-automation app active in the project (APP_DISABLED); turning rules off always works. Only events of verified authors move items, with that author's own rights; a move the board does not allow is skipped. See get_scm_rules for the rules.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateScmRules(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "A created branch starts its story (KANBAN projects only: true in a Scrum project is refused with PROJECT_TYPE_MISMATCH); omit to keep", required = false) Boolean startStoryOnBranch,
            @McpToolParam(description = "A merged review closes the tasks it references; omit to keep", required = false) Boolean closeTasksOnMerge,
            @McpToolParam(description = "A closing keyword in a default-branch commit closes the task; omit to keep", required = false) Boolean closeTaskOnClosingCommit,
            @McpToolParam(description = "A merged review completes the stories it references; omit to keep", required = false) Boolean closeStoryOnMerge) {
        return support.call(() -> settings.updateRules(projectId, new ScmRulesRequest(startStoryOnBranch,
                closeTasksOnMerge, closeTaskOnClosingCommit, closeStoryOnMerge)));
    }

    @McpTool(name = "create_story_branches",
            description = "Create the story's branch (named from the project branch template) on the forge, from each repository's default branch: in the given repositories, else in the repositories of the story's tasks, else in every linked repository. An existing branch is reported EXISTS. Returns [{repositoryId, repositoryPath, branch, url, status CREATED|EXISTS|FAILED, code}].",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = true))
    public Object createStoryBranches(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the story") Long storyId,
            @McpToolParam(description = "Ids of linked repositories (see list_repositories); omit for the default choice", required = false) List<Long> repositoryIds) {
        return support.call(() -> branches.createStoryBranches(projectId, storyId,
                support.validated(new CreateBranchesRequest(repositoryIds))));
    }
}
