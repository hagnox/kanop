// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import org.tbounsiar.kanop.scripting.engine.ScriptDefinition;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;

public record HookDefinition(String name, String on, HookMode mode, String runAs, HookFilter filter,
                             int retryMax, long backoffSeconds, ScriptDefinition script, ScriptLimits limits) {
}
