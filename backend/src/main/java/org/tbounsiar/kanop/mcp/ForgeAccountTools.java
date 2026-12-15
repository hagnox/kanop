// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.LinkForgeAccountRequest;
import org.tbounsiar.kanop.api.service.ScmAccountService;

// A linked account attributes development links only once the Product Owner or the Scrum Master confirms it.
@Component
@RequiredArgsConstructor
public class ForgeAccountTools {

    private final ToolSupport support;
    private final ScmAccountService accounts;

    @McpTool(name = "list_my_forge_accounts",
            description = "List the forge connections (GitHub, GitLab, Gitea, Forgejo, Bitbucket Cloud) of your projects, each with your account on it (login, whether a Product Owner or Scrum Master confirmed it) or null.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listMyForgeAccounts() {
        return support.call(accounts::mine);
    }

    @McpTool(name = "link_forge_account",
            description = "Link your account on a forge connection of one of your projects: a GitHub, Gitea or Forgejo login, a GitLab username or, on Bitbucket Cloud, the Atlassian account id (557058:...), looked up on the forge. It replaces your previous account on that connection; a different account must be confirmed again before your pull requests, branches and commits are attributed to you.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = true))
    public Object linkForgeAccount(
            @McpToolParam(description = "Numeric id of the forge connection (see list_my_forge_accounts)") Long connectionId,
            @McpToolParam(description = "Your login on that forge (Bitbucket Cloud: your Atlassian account id)") String login) {
        return support.call(() -> accounts.link(connectionId, support.validated(new LinkForgeAccountRequest(login))));
    }

    @McpTool(name = "unlink_forge_account",
            description = "Destructive: remove your account from a forge connection. Links already attributed to you keep their author.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object unlinkForgeAccount(
            @McpToolParam(description = "Numeric id of the forge connection") Long connectionId) {
        return support.run(() -> accounts.unlink(connectionId));
    }

    @McpTool(name = "list_forge_accounts",
            description = "List the accounts members linked on a forge connection of a project, confirmed or not (Product Owner or Scrum Master).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listForgeAccounts(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the forge connection (see list_scm_connections)") Long connectionId) {
        return support.call(() -> accounts.list(projectId, connectionId));
    }

    @McpTool(name = "confirm_forge_account",
            description = "Confirm that a forge account belongs to the member who linked it (Product Owner or Scrum Master), so that the pull requests, branches and commits of that account are attributed to the member.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object confirmForgeAccount(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the forge connection") Long connectionId,
            @McpToolParam(description = "Numeric id of the account (see list_forge_accounts)") Long accountId) {
        return support.call(() -> accounts.confirm(projectId, connectionId, accountId));
    }

    @McpTool(name = "remove_forge_account",
            description = "Destructive: remove a member's account from a forge connection (Product Owner or Scrum Master), for example a claim on someone else's login. Links already attributed keep their author.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object removeForgeAccount(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the forge connection") Long connectionId,
            @McpToolParam(description = "Numeric id of the account (see list_forge_accounts)") Long accountId) {
        return support.run(() -> accounts.remove(projectId, connectionId, accountId));
    }
}
