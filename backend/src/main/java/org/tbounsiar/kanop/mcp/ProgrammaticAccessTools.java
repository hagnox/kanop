// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.service.AdminProgrammaticAccessService;

@Component
@RequiredArgsConstructor
public class ProgrammaticAccessTools {

    private final ToolSupport support;
    private final AdminProgrammaticAccessService service;

    @McpTool(name = "get_programmatic_access", description = "Administrators only. Get the instance switches of programmatic access: personal access tokens for the REST API and the command line (personalTokensEnabled; tokens holding only kanop.scim are never stopped) and the MCP server for external clients (mcpEnabled; personal tokens and OAuth). lockedBy names the configuration property that forces a switch off (null when none). activePersonalTokens and activeMcpTokens count the active personal access tokens each switch stops.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getProgrammaticAccess() {
        return support.call(service::get);
    }

    @McpTool(name = "disable_programmatic_access", description = "Destructive: administrators only. Turn off personal access tokens (access PERSONAL_TOKENS: REST API, command line and MCP with a personal token) or the MCP server (access MCP: every MCP client, OAuth included). Tokens are kept but refused while off. A switch is turned on again only in the web application or the configuration, never through MCP. Turning off the MCP server ends this connection.",
            annotations = @McpTool.McpAnnotations(destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object disableProgrammaticAccess(
            @McpToolParam(description = "PERSONAL_TOKENS or MCP") ProgrammaticAccessSwitch access) {
        return support.call(() -> service.turnOff(access));
    }
}
