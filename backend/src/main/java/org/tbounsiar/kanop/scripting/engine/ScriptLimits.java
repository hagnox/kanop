// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.time.Duration;

public record ScriptLimits(long statements, Duration timeout) {

    public ScriptLimits cappedBy(ScriptLimits ceiling) {
        return new ScriptLimits(Math.min(statements, ceiling.statements),
                timeout.compareTo(ceiling.timeout) <= 0 ? timeout : ceiling.timeout);
    }
}
