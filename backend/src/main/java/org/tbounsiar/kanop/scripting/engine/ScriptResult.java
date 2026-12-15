// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.time.Instant;
import tools.jackson.databind.JsonNode;

// Either output (possibly a null node) or failure is set.
public record ScriptResult(JsonNode output, ScriptFailure failure, Instant startedAt, long durationMs) {

    public boolean succeeded() {
        return failure == null;
    }
}
