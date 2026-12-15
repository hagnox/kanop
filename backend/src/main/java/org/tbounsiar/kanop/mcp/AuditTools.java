// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.AuditQuery;
import org.tbounsiar.kanop.api.dto.AuditSettingsDto;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.service.AdminAuditService;
import org.tbounsiar.kanop.api.service.AuditExport;
import org.tbounsiar.kanop.api.service.AuditExportFormat;

@Component
@RequiredArgsConstructor
public class AuditTools {

    private static final int DEFAULT_PAGE_SIZE = 20;

    private final ToolSupport support;
    private final AdminAuditService audit;
    private final AuditExport export;

    @McpTool(name = "list_audit_events", description = "Administrators only. List the audit log of the instance, newest first, with paging (total in the result): sign-ins (failed ones keep the typed name), sign-outs, access tokens created or revoked, account changes, team and project memberships, script reloads, each with time, actor, action, outcome, target, detail and client address.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listAuditEvents(
            @McpToolParam(description = "First day (yyyy-MM-dd), inclusive", required = false) LocalDate from,
            @McpToolParam(description = "Last day (yyyy-MM-dd), inclusive", required = false) LocalDate to,
            @McpToolParam(description = "User name of the actor, exact and case-insensitive", required = false) String actor,
            @McpToolParam(description = "Action, such as SIGN_IN, TOKEN_CREATED or PROJECT_MEMBER_SET", required = false) AuditAction action,
            @McpToolParam(description = "SUCCESS or FAILURE", required = false) AuditOutcome outcome,
            @McpToolParam(description = "Page number, from 0 (default 0)", required = false) Integer page,
            @McpToolParam(description = "Page size, 1 to 100 (default 20)", required = false) Integer size) {
        return support.call(() -> audit.list(new AuditQuery(from, to, actor, action, outcome),
                ToolSupport.keep(page, 0), ToolSupport.keep(size, DEFAULT_PAGE_SIZE)));
    }

    @McpTool(name = "get_audit_settings", description = "Administrators only. Get the settings of the audit log: retentionDays, how many days events are kept before the hourly purge deletes them (default 365).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getAuditSettings() {
        return support.call(audit::settings);
    }

    @McpTool(name = "update_audit_settings", description = "Destructive: administrators only. Set how many days the audit log keeps its events (retentionDays, 30 to 3650). Events older than that are deleted by the hourly purge, which records how many it deleted; a shorter retention deletes events for good. The change itself is recorded.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object updateAuditSettings(
            @McpToolParam(description = "Days the events are kept, 30 to 3650") Integer retentionDays) {
        return support.call(() -> audit.updateSettings(support.validated(new AuditSettingsDto(retentionDays))));
    }

    @McpTool(name = "export_audit_events", description = "Administrators only. Export the audit log of the instance as a CSV or JSON document, newest first, with the same filters as list_audit_events and every event that matches them (no paging). The result is the document itself: one CSV line per event after a header line (id, occurredAt, actorId, actorName, action, outcome, targetType, targetId, targetLabel, detail, ipAddress), or a JSON array of the events. Refused with EXPORT_TOO_LARGE above 10000 events: narrow the period or the filters.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object exportAuditEvents(
            @McpToolParam(description = "CSV or JSON") AuditExportFormat format,
            @McpToolParam(description = "First day (yyyy-MM-dd), inclusive", required = false) LocalDate from,
            @McpToolParam(description = "Last day (yyyy-MM-dd), inclusive", required = false) LocalDate to,
            @McpToolParam(description = "User name of the actor, exact and case-insensitive", required = false) String actor,
            @McpToolParam(description = "Action, such as SIGN_IN, TOKEN_CREATED or PROJECT_MEMBER_SET", required = false) AuditAction action,
            @McpToolParam(description = "SUCCESS or FAILURE", required = false) AuditOutcome outcome) {
        return support.call(() -> CallToolResult.builder()
                .addTextContent(export.document(new AuditQuery(from, to, actor, action, outcome), format))
                .build());
    }
}
