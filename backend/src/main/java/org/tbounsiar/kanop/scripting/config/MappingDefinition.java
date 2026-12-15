// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.time.ZoneId;
import java.util.List;
import org.tbounsiar.kanop.api.dto.RemovalLimit;
import org.tbounsiar.kanop.scripting.engine.ScriptDefinition;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;

// dryRun: every run only reports its diff, nothing is applied. maxRemovals null = no removal guard.
public record MappingDefinition(String name, boolean onLogin, List<String> crons, ZoneId zone, boolean dryRun,
                                RemovalLimit maxRemovals, ScriptDefinition script, ScriptLimits limits) {

    public boolean scheduled() {
        return !crons.isEmpty();
    }
}
