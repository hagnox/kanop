// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.nio.file.Path;
import org.graalvm.polyglot.Source;

// An entry module ready to run: content already transpiled, Source built once so the shared engine
// reuses its parse across executions.
public record ScriptDefinition(String label, Path entry, Source source) {
}
