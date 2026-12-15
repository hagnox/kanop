// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.CreateDocSpaceRequest;
import org.tbounsiar.kanop.api.dto.SetDocSpaceMemberRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocSpaceRequest;
import org.tbounsiar.kanop.api.model.DocSpaceRole;
import org.tbounsiar.kanop.api.service.DocSpaceService;

/**
 * Documentation spaces: page trees outside any project, with their own members. Their pages are handled by the
 * page tools with spaceId instead of projectId.
 */
@Component
@RequiredArgsConstructor
public class DocSpaceTools {

    private static final String NOT_FOUND = " A space the caller is not a member of answers DOC_SPACE_NOT_FOUND.";

    private final ToolSupport support;
    private final DocSpaceService spaces;

    @McpTool(name = "list_doc_spaces",
            description = "List the documentation spaces the caller is a member of (administrators: every space), by key: id, key, name, role (READER, WRITER or MANAGER; null for an administrator who is not a member), createdAt. A space's pages are read with list_doc_pages and spaceId; its page references are <key>-D<uid>.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listDocSpaces() {
        return support.call(spaces::list);
    }

    @McpTool(name = "get_doc_space",
            description = "Get a documentation space with the caller's role in it." + NOT_FOUND,
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getDocSpace(
            @McpToolParam(description = "Numeric id of the documentation space") Long spaceId) {
        return support.call(() -> spaces.get(spaceId));
    }

    @McpTool(name = "create_doc_space",
            description = "Administrators only. Create a documentation space; the caller becomes its manager. The key follows the project key rule and shares the project keys' namespace: a key already used by a project or a space answers DOC_SPACE_KEY_TAKEN.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createDocSpace(
            @McpToolParam(description = "Key, up to 10 upper case letters and digits with at least one letter, e.g. ARCH") String key,
            @McpToolParam(description = "Name, up to 200 characters") String name) {
        return support.call(() -> spaces.create(support.validated(new CreateDocSpaceRequest(key, name))));
    }

    @McpTool(name = "update_doc_space",
            description = "Rename a documentation space (its managers and the administrators). The key cannot change." + NOT_FOUND,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateDocSpace(
            @McpToolParam(description = "Numeric id of the documentation space") Long spaceId,
            @McpToolParam(description = "New name, up to 200 characters") String name) {
        return support.call(() -> spaces.update(spaceId, support.validated(new UpdateDocSpaceRequest(name))));
    }

    @McpTool(name = "delete_doc_space",
            description = "Destructive: delete a documentation space (its managers and the administrators) with all its pages, their versions, attachments and comments, and its members. Cannot be undone." + NOT_FOUND,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object deleteDocSpace(
            @McpToolParam(description = "Numeric id of the documentation space") Long spaceId) {
        return support.run(() -> spaces.delete(spaceId));
    }

    @McpTool(name = "list_doc_space_members",
            description = "List the members of a documentation space with their role: READER reads and comments the pages, WRITER also writes them, MANAGER also manages the members and the space." + NOT_FOUND,
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listDocSpaceMembers(
            @McpToolParam(description = "Numeric id of the documentation space") Long spaceId) {
        return support.call(() -> spaces.members(spaceId));
    }

    @McpTool(name = "set_doc_space_member",
            description = "Add a user to a documentation space or change their role (its managers and the administrators). Downgrading the last manager answers DOC_SPACE_LAST_MANAGER." + NOT_FOUND,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object setDocSpaceMember(
            @McpToolParam(description = "Numeric id of the documentation space") Long spaceId,
            @McpToolParam(description = "Numeric id of the user") Long userId,
            @McpToolParam(description = "Role: READER, WRITER or MANAGER") DocSpaceRole role) {
        return support.call(() -> spaces.setMember(spaceId, userId,
                support.validated(new SetDocSpaceMemberRequest(role))));
    }

    @McpTool(name = "remove_doc_space_member",
            description = "Destructive: remove a user from a documentation space (its managers and the administrators); they lose access to its pages. Removing the last manager answers DOC_SPACE_LAST_MANAGER." + NOT_FOUND,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object removeDocSpaceMember(
            @McpToolParam(description = "Numeric id of the documentation space") Long spaceId,
            @McpToolParam(description = "Numeric id of the user") Long userId) {
        return support.run(() -> spaces.removeMember(spaceId, userId));
    }
}
