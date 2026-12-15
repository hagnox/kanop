// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Compares the REST endpoints of the server with the parity list: each endpoint names the MCP tools doing the same
 * work, or {@code excluded: <key>} with a reason recorded under {@code exclusions}.
 */
public final class RestMcpParity {

    public static final String EXCLUDED = "excluded: ";

    private RestMcpParity() {
    }

    /** Every problem found, one readable line each; empty when the list matches the server. */
    public static List<String> problems(Set<String> endpoints, Map<String, String> entries,
                                        Map<String, String> exclusions, Set<String> tools) {
        List<String> problems = new ArrayList<>();
        Set<String> missing = new TreeSet<>(endpoints);
        missing.removeAll(entries.keySet());
        missing.forEach(endpoint -> problems.add(
                "no MCP tool and no recorded exclusion: \"%s\": \"<tool> or excluded: <key>\"".formatted(endpoint)));
        new TreeSet<>(entries.keySet()).forEach(endpoint -> {
            if (!endpoints.contains(endpoint)) {
                problems.add("listed but not served (remove it): " + endpoint);
                return;
            }
            String value = entries.get(endpoint);
            if (value.startsWith(EXCLUDED)) {
                String key = value.substring(EXCLUDED.length());
                if (!exclusions.containsKey(key)) {
                    problems.add("unknown exclusion \"%s\" for %s".formatted(key, endpoint));
                }
                return;
            }
            Arrays.stream(value.split(","))
                    .map(String::strip)
                    .filter(tool -> !tools.contains(tool))
                    .forEach(tool -> problems.add("unknown MCP tool \"%s\" for %s".formatted(tool, endpoint)));
        });
        return problems;
    }
}
