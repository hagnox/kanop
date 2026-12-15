// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import io.modelcontextprotocol.server.McpStatelessServerFeatures.SyncToolSpecification;
import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.Tool;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.core.Ordered;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * Applies the limits of a personal access token to every MCP tool: a tool not declared read-only
 * ({@code readOnlyHint}) is refused to a read-only token, and a {@code projectId} outside the token's projects is
 * answered as not found. Ordered before {@link ToolReferences}, so it wraps the tools first and sees the project id
 * the reference resolved to.
 */
public class TokenLimitedTools implements BeanPostProcessor, Ordered {

    private static final String PROJECT = "projectId";
    // Ending its own access only takes rights away, so a read-only token may log out too.
    private static final Set<String> ALWAYS_ALLOWED = Set.of("revoke_current_token");

    private final ObjectProvider<ToolSupport> support;

    public TokenLimitedTools(ObjectProvider<ToolSupport> support) {
        this.support = support;
    }

    @Override
    public int getOrder() {
        return 0;
    }

    @Override
    public Object postProcessAfterInitialization(Object bean, String beanName) {
        if (!ToolReferences.TOOL_SPECIFICATIONS.equals(beanName) || !(bean instanceof List<?> list)) {
            return bean;
        }
        return list.stream().map(item -> item instanceof SyncToolSpecification specification
                ? wrap(specification) : item).toList();
    }

    public static boolean readOnly(Tool tool) {
        return tool.annotations() != null && Boolean.TRUE.equals(tool.annotations().readOnlyHint());
    }

    private SyncToolSpecification wrap(SyncToolSpecification specification) {
        boolean readOnly = readOnly(specification.tool())
                || ALWAYS_ALLOWED.contains(specification.tool().name());
        return new SyncToolSpecification(specification.tool(), (context, request) -> {
            TokenLimits limits = TokenLimits.current();
            if (TokenLimits.NONE.equals(limits)) {
                return specification.callHandler().apply(context, request);
            }
            Object result = support.getObject().call(() -> {
                if (!readOnly) {
                    limits.requireWrite();
                }
                Map<String, Object> arguments = request.arguments();
                if (arguments != null && arguments.get(PROJECT) instanceof Number projectId) {
                    limits.requireProject(projectId.longValue());
                }
                return specification.callHandler().apply(context, request);
            });
            return (CallToolResult) result;
        });
    }
}
