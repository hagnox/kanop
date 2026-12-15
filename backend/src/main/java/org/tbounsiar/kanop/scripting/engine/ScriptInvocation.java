// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import org.tbounsiar.kanop.scripting.config.GlobalSettings;
import tools.jackson.databind.JsonNode;

// depth = nesting level the run executes at (1 for a run caused by a user action); runAs null = the caller,
// NO_IDENTITY = no Kanop user at all (kanop.* data calls are refused, kanop.http still works).
public record ScriptInvocation(String name, ScriptDefinition script, ScriptSandbox sandbox, GlobalSettings settings,
                               ScriptLimits limits, String runAs, JsonNode input, boolean readOnly, int depth) {

    // Not a valid username, so it can never name a real account.
    public static final String NO_IDENTITY = "@none";
}
