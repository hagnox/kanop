// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import java.util.function.Supplier;

/**
 * Why a state changed when it was not a plain user action. label is shown with the kind (sprint
 * number, release name, or repository path and branch, review or commit for a forge event).
 */
public record StateChangeCause(Kind kind, String label) {

    public enum Kind {
        SPRINT_STARTED, SPRINT_CLOSED, SPRINT_DELETED, RELEASE_DELETED,
        FORGE_BRANCH_CREATED, FORGE_REVIEW_MERGED, FORGE_CLOSING_COMMIT, FORGE_ISSUE_CLOSED, FORGE_ISSUE_REOPENED
    }

    private static final ThreadLocal<StateChangeCause> CURRENT = new ThreadLocal<>();

    /**
     * Runs an action whose state changes all have this cause. Automatic transitions go through the
     * regular services (so their rules and rights apply), which know nothing of the cause; the state
     * transitions read it here when their caller gives none.
     */
    public static <T> T during(StateChangeCause cause, Supplier<T> action) {
        StateChangeCause previous = CURRENT.get();
        CURRENT.set(cause);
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

    /** The cause given by the caller, else the one of the enclosing {@link #during} (may be null). */
    public static StateChangeCause orCurrent(StateChangeCause cause) {
        return cause != null ? cause : CURRENT.get();
    }
}
