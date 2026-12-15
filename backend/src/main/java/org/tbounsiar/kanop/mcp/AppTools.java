// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.ProjectAppService;

@Component
@RequiredArgsConstructor
public class AppTools {

    private final ToolSupport support;
    private final ProjectAppService apps;

    @McpTool(name = "list_apps",
            description = "List the apps of the catalogue for a project: id, name, description, docsPath (page of the documentation site), enabled (switched on in the project), active (the app acts, the same as enabled), and who switched it last and when.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listProjectApps(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> apps.list(projectId));
    }

    @McpTool(name = "enable_app",
            description = "Enable an app in a project (Product Owner or Scrum Master). Settings and data kept from an earlier activation apply again unchanged.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object enableProjectApp(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Id of the app, e.g. forge-automation (see list_apps)") String appId) {
        return support.call(() -> apps.enable(projectId, appId));
    }

    @McpTool(name = "disable_app",
            description = "Disable an app in a project (Product Owner or Scrum Master): it stops acting and its screens are hidden; its settings and data are kept for a later activation.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object disableProjectApp(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Id of the app, e.g. forge-automation (see list_apps)") String appId) {
        return support.call(() -> apps.disable(projectId, appId));
    }
}
