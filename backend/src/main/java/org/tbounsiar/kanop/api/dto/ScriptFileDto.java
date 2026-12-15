// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.scripting.config.ConfigFileStatus;

// One file of the scripting config folder. summary is null for a rejected file.
public record ScriptFileDto(Kind kind, String name, String file, ConfigFileStatus.Status status, String message,
                            String summary) {

    public enum Kind {
        HOOK, ENDPOINT, SCHEDULE, MAPPING, GLOBAL
    }
}
