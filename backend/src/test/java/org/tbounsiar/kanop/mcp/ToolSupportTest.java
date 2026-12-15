// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import static org.junit.jupiter.api.Assertions.assertEquals;

import io.modelcontextprotocol.spec.McpSchema.CallToolResult;
import io.modelcontextprotocol.spec.McpSchema.TextContent;
import org.junit.jupiter.api.Test;

class ToolSupportTest {

    @Test
    void unexpectedExceptionIsHiddenBehindAGenericError() {
        ToolSupport support = new ToolSupport(null);
        CallToolResult result = (CallToolResult) support.call(() -> {
            throw new IllegalArgumentException("jdbc:secret detail");
        });
        assertEquals(Boolean.TRUE, result.isError());
        assertEquals("INTERNAL_ERROR", ((TextContent) result.content().get(0)).text());
    }
}
