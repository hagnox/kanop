// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RestMcpParityTest {

    private static final Map<String, String> EXCLUSIONS = Map.of("secrets", "Secrets never reach a conversation");
    private static final Set<String> TOOLS = Set.of("list_tags", "get_tag");

    @Test
    void matchingListHasNoProblem() {
        assertThat(RestMcpParity.problems(Set.of("GET /api/v1/admin/tags", "PUT /api/v1/me/password"),
                Map.of("GET /api/v1/admin/tags", "list_tags, get_tag", "PUT /api/v1/me/password", "excluded: secrets"),
                EXCLUSIONS, TOOLS)).isEmpty();
    }

    @Test
    void newEndpointWithoutToolOrExclusionIsNamed() {
        assertThat(RestMcpParity.problems(Set.of("GET /api/v1/admin/tags", "POST /api/v1/new"),
                Map.of("GET /api/v1/admin/tags", "list_tags"), EXCLUSIONS, TOOLS))
                .singleElement().asString().contains("no MCP tool and no recorded exclusion").contains("POST /api/v1/new");
    }

    @Test
    void removedEndpointUnknownToolAndUnknownExclusionAreNamed() {
        assertThat(RestMcpParity.problems(Set.of("GET /a", "GET /b"),
                Map.of("GET /a", "list_tags, gone_tool", "GET /b", "excluded: nope", "GET /c", "list_tags"),
                EXCLUSIONS, TOOLS))
                .containsExactlyInAnyOrder(
                        "unknown MCP tool \"gone_tool\" for GET /a",
                        "unknown exclusion \"nope\" for GET /b",
                        "listed but not served (remove it): GET /c");
    }
}
