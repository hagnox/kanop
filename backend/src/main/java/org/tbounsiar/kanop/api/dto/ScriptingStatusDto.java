// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.config.KanopProperties.Scripting.Reload;

// dir is the basename of the config folder only, never its full path.
public record ScriptingStatusDto(boolean enabled, String dir, Reload reloadMode, Engine engine, Instant loadedAt,
                                 List<ScriptFileDto> files) {

    public record Engine(String version, boolean optimized) {
    }

    public static ScriptingStatusDto disabled() {
        return new ScriptingStatusDto(false, null, null, null, null, List.of());
    }
}
