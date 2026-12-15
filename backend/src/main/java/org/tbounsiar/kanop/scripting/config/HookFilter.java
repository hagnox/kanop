// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.util.Set;

// Empty sets match everything.
public record HookFilter(Set<String> states, Set<String> from, Set<String> to, Set<String> projectKeys) {

    public boolean matches(String projectKey, String state, String fromState, String toState) {
        return accepts(projectKeys, projectKey) && accepts(states, state) && accepts(from, fromState)
                && accepts(to, toState);
    }

    private static boolean accepts(Set<String> allowed, String value) {
        return allowed.isEmpty() || (value != null && allowed.contains(value));
    }
}
