// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import java.util.function.Supplier;

/**
 * Where a change came from when the person did not make it directly. The change still goes through the regular
 * services, as the person and with their rights; the item history and the audit trail read the source here.
 */
public enum ChangeSource {
    ASSISTANT;

    private static final ThreadLocal<ChangeSource> CURRENT = new ThreadLocal<>();

    public static <T> T during(ChangeSource source, Supplier<T> action) {
        ChangeSource previous = CURRENT.get();
        CURRENT.set(source);
        try {
            return action.get();
        } finally {
            if (previous == null) {
                CURRENT.remove();
            } else {
                CURRENT.set(previous);
            }
        }
    }

    /** The source of the enclosing {@link #during}, or null for a direct change. */
    public static ChangeSource current() {
        return CURRENT.get();
    }
}
