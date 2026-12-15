// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.ScriptText;

public record ConfigFileStatus(String file, String name, Status status, String message) {

    public enum Status {
        OK, ERROR
    }

    static ConfigFileStatus ok(String file, String name) {
        return new ConfigFileStatus(file, name, Status.OK, null);
    }

    // Messages quote the files (names, users, script syntax errors): logged and shown to administrators.
    static ConfigFileStatus error(String file, String name, String message) {
        return new ConfigFileStatus(file, name, Status.ERROR, ScriptText.clean(message, ScriptHistory.MAX_ERROR));
    }
}
