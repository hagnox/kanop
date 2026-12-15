// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.function.Predicate;
import org.springframework.http.HttpStatus;
import org.springframework.web.filter.OncePerRequestFilter;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.service.ProgrammaticAccess;

/**
 * With the MCP server off, what serves MCP clients answers 404 before any authentication, whatever the token:
 * a client probing the server finds nothing to connect to.
 */
final class McpServerSwitchFilter extends OncePerRequestFilter {

    private final ProgrammaticAccess access;
    private final ApiSecurityHandlers handlers;
    private final Predicate<HttpServletRequest> servesMcpClients;

    McpServerSwitchFilter(ProgrammaticAccess access, ApiSecurityHandlers handlers,
                          Predicate<HttpServletRequest> servesMcpClients) {
        this.access = access;
        this.handlers = handlers;
        this.servesMcpClients = servesMcpClients;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (servesMcpClients.test(request) && !access.isOn(ProgrammaticAccessSwitch.MCP)) {
            handlers.writeError(response, HttpStatus.NOT_FOUND, Code.MCP_SERVER_DISABLED,
                    ProgrammaticAccess.MCP_DISABLED_MESSAGE);
            return;
        }
        chain.doFilter(request, response);
    }
}
