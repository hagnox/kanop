// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Then;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.tbounsiar.kanop.mcp.RestMcpParity;

import static org.assertj.core.api.Assertions.assertThat;

public class McpParitySteps {

    private static final Path RESOURCES = Path.of(System.getProperty("basedir", "."), "src", "test", "resources");
    /** Every REST endpoint with the tools doing the same work or the recorded reason it has none. */
    private static final Path PARITY = RESOURCES.resolve("mcp-rest-parity.json");
    private static final Path TOOL_CATALOGUE = RESOURCES.resolve("mcp-tools.json");

    private final RequestMappingHandlerMapping mappings;

    public McpParitySteps(@Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping mappings) {
        this.mappings = mappings;
    }

    @Then("every REST endpoint has an MCP tool or a recorded exclusion")
    public void everyEndpointCovered() throws Exception {
        String parity = Files.readString(PARITY);
        Map<String, String> entries = JsonPath.read(parity, "$.endpoints");
        Map<String, String> exclusions = JsonPath.read(parity, "$.exclusions");
        List<String> toolNames = JsonPath.read(Files.readString(TOOL_CATALOGUE), "$[*].name");
        List<String> problems = RestMcpParity.problems(endpoints(), entries, exclusions, Set.copyOf(toolNames));
        assertThat(problems)
                .as("REST endpoints against %s (a tool name, several separated by commas, or \"excluded: <key>\""
                        + " with the reason under exclusions)", PARITY)
                .isEmpty();
    }

    private Set<String> endpoints() {
        Set<String> endpoints = new TreeSet<>();
        mappings.getHandlerMethods().forEach((info, handler) -> {
            if (!servedByKanop(handler.getBeanType())) {
                return;
            }
            methods(info).forEach(method -> info.getPatternValues()
                    .forEach(pattern -> endpoints.add(method + " " + pattern)));
        });
        return endpoints;
    }

    /** Leaves out Spring's own error controller and the controllers the tests add. */
    private static boolean servedByKanop(Class<?> type) {
        if (!type.getPackageName().startsWith("org.tbounsiar.kanop")) {
            return false;
        }
        var source = type.getProtectionDomain().getCodeSource();
        return source == null || !source.getLocation().toString().contains("test-classes");
    }

    private static List<String> methods(RequestMappingInfo info) {
        var methods = info.getMethodsCondition().getMethods();
        return methods.isEmpty() ? List.of("ANY") : methods.stream().map(Enum::name).sorted().toList();
    }
}
