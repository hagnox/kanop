// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

// Nesting depth of script runs on the current thread: events caused by a script carry it so hooks
// triggering hooks stop after a few levels instead of looping.
public final class ScriptScope {

    public static final int MAX_DEPTH = 3;

    private static final ThreadLocal<Integer> DEPTH = ThreadLocal.withInitial(() -> 0);

    private ScriptScope() {
    }

    public static int depth() {
        return DEPTH.get();
    }

    static int enter(int depth) {
        int previous = DEPTH.get();
        DEPTH.set(depth);
        return previous;
    }

    static void restore(int previous) {
        if (previous == 0) {
            DEPTH.remove();
        } else {
            DEPTH.set(previous);
        }
    }
}
