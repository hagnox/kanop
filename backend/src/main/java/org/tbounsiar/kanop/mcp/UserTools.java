// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.PreferencesDto;
import org.tbounsiar.kanop.api.dto.UpdatePreferencesRequest;
import org.tbounsiar.kanop.api.dto.UpdateProfileRequest;
import org.tbounsiar.kanop.api.dto.UserDto;
import org.tbounsiar.kanop.api.service.ActivityFeedService;
import org.tbounsiar.kanop.api.service.CurrentTokenService;
import org.tbounsiar.kanop.api.service.PhotoSanitizer;
import org.tbounsiar.kanop.api.service.UserPhotoService;
import org.tbounsiar.kanop.api.service.UserService;

// No password change tool: a password must not travel through a conversation (see UserAdminTools).
@Component
@RequiredArgsConstructor
public class UserTools {

    private final ToolSupport support;
    private final UserService users;
    private final ActivityFeedService activities;
    private final CurrentTokenService currentToken;
    private final UserPhotoService photos;

    @McpTool(name = "get_current_user", description = "Get the account of the current user: id, username, email, first and last name, administrator flag and whether a password is set.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getCurrentUser() {
        return support.call(users::me);
    }

    // The e-mail is refused rather than dropped from the parameters, so a client asking for it gets an explicit error.
    @McpTool(name = "update_profile", description = "Change the first or last name of the current user; omitted fields are kept. The email cannot be changed here (FORBIDDEN): the user changes it in the web application, with the current password.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateProfile(
            @McpToolParam(description = "Leave out: any email other than the current one is refused (FORBIDDEN)", required = false) String email,
            @McpToolParam(description = "New first name, up to 100 characters", required = false) String firstName,
            @McpToolParam(description = "New last name, up to 100 characters", required = false) String lastName) {
        return support.call(() -> {
            UserDto current = users.me();
            return users.updateMe(support.validated(new UpdateProfileRequest(
                    ToolSupport.keep(email, current.email()), ToolSupport.keep(firstName, current.firstName()),
                    ToolSupport.keep(lastName, current.lastName()), null)));
        });
    }

    @McpTool(name = "get_preferences", description = "Get the preferences of the current user: email notifications on or off, interface language (en or fr).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getPreferences() {
        return support.call(users::preferences);
    }

    @McpTool(name = "update_preferences", description = "Change the preferences of the current user; omitted fields are kept.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updatePreferences(
            @McpToolParam(description = "true to receive the notification emails", required = false) Boolean emailNotifications,
            @McpToolParam(description = "Interface language, en or fr", required = false) String language) {
        return support.call(() -> {
            PreferencesDto current = users.preferences();
            return users.updatePreferences(support.validated(new UpdatePreferencesRequest(
                    ToolSupport.keep(emailNotifications, current.emailNotifications()),
                    ToolSupport.keep(language, current.language()))));
        });
    }

    @McpTool(name = "set_my_photo", description = "Set the profile photo of the current user, replacing any previous one, and return the account with its new photoUrl. The image is a PNG or JPEG sent as base64, at most 2 MiB and 4096 pixels per side; its type is read from the bytes (UNSUPPORTED_PHOTO_TYPE otherwise), it is re-encoded without metadata and scaled down to 256 pixels. PHOTO_TOO_LARGE above the size limit, INVALID_PHOTO for an empty or damaged image.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object setMyPhoto(
            @McpToolParam(description = "The PNG or JPEG image as base64") String content) {
        return support.call(() -> photos.upload(
                Base64Files.decode(content, PhotoSanitizer.MAX_BYTES, PhotoSanitizer::tooLarge)));
    }

    @McpTool(name = "delete_my_photo", description = "Destructive: remove the profile photo of the current user, who is then shown with initials. Cannot be undone; nothing happens without a photo.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object deleteMyPhoto() {
        return support.run(photos::delete);
    }

    @McpTool(name = "list_my_activities", description = "List the recent activities of the projects of the current user (the activity feed), newest first, each marked read or unread.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listMyActivities() {
        return support.call(activities::recent);
    }

    @McpTool(name = "get_my_activity_unread_count", description = "Count the activities of the feed of the current user not read yet.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getMyActivityUnreadCount() {
        return support.call(activities::unreadCount);
    }

    @McpTool(name = "mark_my_activities_read", description = "Mark every activity of the feed of the current user as read.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object markMyActivitiesRead() {
        return support.run(activities::markRead);
    }

    @McpTool(name = "get_current_token", description = "Describe the credential this call is made with: its type (PERSONAL_ACCESS_TOKEN or OAUTH), the name, scopes and expiry of a personal access token, its level (READ: only reads, WRITE: reads and writes, always within the rights of its user) and the projects it is limited to (null: every project of its user).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getCurrentToken() {
        return support.call(currentToken::current);
    }

    @McpTool(name = "revoke_current_token", description = "Destructive: revoke, for good, the access token this call is made with (a personal access token or an OAuth token); every later call with it is refused. Logs a client out; the other tokens of the user are kept.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object revokeCurrentToken() {
        return support.run(currentToken::revokeCurrent);
    }

    @McpTool(name = "search_users", description = "Search the enabled users whose username, first or last name contains the query (2 characters or more), to find the id of a user to add to a project or a team. Returns id, username, first and last name.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object searchUsers(
            @McpToolParam(description = "Text contained in the username, first or last name, 2 characters or more (case-insensitive)") String query) {
        return support.call(() -> users.search(query));
    }
}
