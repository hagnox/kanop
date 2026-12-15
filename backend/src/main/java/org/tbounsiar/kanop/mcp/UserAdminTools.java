// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.AdminUserDto;
import org.tbounsiar.kanop.api.dto.CreateUserRequest;
import org.tbounsiar.kanop.api.dto.UpdateUserRequest;
import org.tbounsiar.kanop.api.dto.UserAdminRequest;
import org.tbounsiar.kanop.api.dto.UserEnabledRequest;
import org.tbounsiar.kanop.api.service.AdminUserService;
import org.tbounsiar.kanop.api.service.PersonalAccessTokenService;

// No tool takes a password: it must not travel through a conversation. Passwords are set through the
// REST API or the UI, or by the user with a password reset.
@Component
@RequiredArgsConstructor
public class UserAdminTools {

    private final ToolSupport support;
    private final AdminUserService users;
    private final PersonalAccessTokenService tokens;

    @McpTool(name = "get_user", description = "Administrators only. Get one user account by id, with its enabled, pending registration and administrator flags.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getUser(@McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.call(() -> users.get(userId));
    }

    @McpTool(name = "list_users", description = "Administrators only. List the user accounts sorted by username, with paging (total in the result). The query (2 characters or more) matches the username, email, first or last name; state is ENABLED, DISABLED, PENDING (self-registered, waiting for their activation link) or ALL (default).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listUsers(
            @McpToolParam(description = "Text contained in the username, email, first or last name (case-insensitive)", required = false) String query,
            @McpToolParam(description = "ENABLED, DISABLED, PENDING or ALL (default)", required = false) AdminUserService.State state,
            @McpToolParam(description = "Page number, from 0 (default 0)", required = false) Integer page,
            @McpToolParam(description = "Page size, 1 to 100 (default 20)", required = false) Integer size) {
        return support.call(() -> users.list(query, state, ToolSupport.keep(page, 0), ToolSupport.keep(size, 20)));
    }

    @McpTool(name = "create_user", description = "Administrators only. Create a user account without password, whatever the self-registration setting; the user sets a password with a password reset, or an administrator sets one in Kanop. The account is never an administrator.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createUser(
            @McpToolParam(description = "Username, 3 to 50 letters, digits, dots, dashes or underscores (stored lowercase)") String username,
            @McpToolParam(description = "Email address, unique") String email,
            @McpToolParam(description = "First name, up to 100 characters") String firstName,
            @McpToolParam(description = "Last name, up to 100 characters") String lastName) {
        return support.call(() -> users.create(support.validated(
                new CreateUserRequest(username, email, firstName, lastName, null))));
    }

    @McpTool(name = "update_user", description = "Administrators only. Change the username, email, first or last name of a user account; omitted fields are kept. Username and email must stay unique.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateUser(
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "New username", required = false) String username,
            @McpToolParam(description = "New email address", required = false) String email,
            @McpToolParam(description = "New first name", required = false) String firstName,
            @McpToolParam(description = "New last name", required = false) String lastName) {
        return support.call(() -> {
            AdminUserDto current = users.get(userId);
            return users.update(userId, support.validated(new UpdateUserRequest(
                    ToolSupport.keep(username, current.username()), ToolSupport.keep(email, current.email()),
                    ToolSupport.keep(firstName, current.firstName()), ToolSupport.keep(lastName, current.lastName()))));
        });
    }

    @McpTool(name = "set_user_enabled", description = "Destructive when disabling. Administrators only. Enable or disable a user account. Disabling refuses the login, ends the user's browser sessions, revokes all their personal access tokens and removes their OAuth authorizations for good (re-enabling restores neither); project memberships are kept. An administrator cannot disable their own account or another administrator.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object setUserEnabled(
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "true to enable, false to disable") Boolean enabled) {
        return support.call(() -> users.setEnabled(userId, support.validated(new UserEnabledRequest(enabled)).enabled()));
    }

    @McpTool(name = "set_user_admin", description = "Destructive when revoking. Administrators only. Grant or revoke the administrator right of a user account. Granting gives that user full control of the whole instance: every team and project, every account, the administration settings and this tool. Only an enabled account with its registration complete can get it (ACCOUNT_NOT_ACTIVE). The user's browser sessions end, so the next sign-in carries the new right; their tokens follow it at once. The last active administrator cannot lose the right (LAST_ADMINISTRATOR). The other administrators are told by mail.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object setUserAdmin(
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "true to grant the administrator right, false to revoke it") Boolean admin) {
        return support.call(() -> users.setAdmin(userId, support.validated(new UserAdminRequest(admin)).admin()));
    }

    @McpTool(name = "activate_user", description = "Administrators only. Activate a self-registered account that is still waiting for the link mailed to its address (registrationPending true): it can sign in at once and its activation links stop working. An account that is not pending is returned unchanged.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object activateUser(@McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.call(() -> users.activate(userId));
    }

    @McpTool(name = "revoke_user_tokens", description = "Destructive: administrators only. Revoke every personal access token of a user for good; the user must create new ones. The token values are never shown.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object revokeUserTokens(@McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.run(() -> tokens.revokeAllOf(userId));
    }
}
