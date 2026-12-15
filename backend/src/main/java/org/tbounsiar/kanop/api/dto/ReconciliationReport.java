// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import java.util.Set;
import org.tbounsiar.kanop.api.model.ProjectRole;

// Diff computed by a mapping run. Users are reported by id only, never by the name or email the
// mapping script returned.
// guard: removal guard verdict; when blocked, nothing was applied.
public record ReconciliationReport(String mapping, boolean applied, Counts counts, Guard guard, List<Change> changes) {

    public record Guard(int managedRows, int removedRows, RemovalLimit limit, boolean blocked) {
    }

    public enum Action {
        ADD, UPDATE, REMOVE, SKIP, CONFLICT, IGNORE
    }

    public record Change(Action action, Long userId, String projectKey, Set<ProjectRole> from,
                         Set<ProjectRole> to, String reason) {
    }

    public record Counts(int added, int updated, int removed, int skipped, int conflicts, int ignored) {

        static Counts of(List<Change> changes) {
            int[] counts = new int[Action.values().length];
            changes.forEach(change -> counts[change.action().ordinal()]++);
            return new Counts(counts[Action.ADD.ordinal()], counts[Action.UPDATE.ordinal()],
                    counts[Action.REMOVE.ordinal()], counts[Action.SKIP.ordinal()],
                    counts[Action.CONFLICT.ordinal()], counts[Action.IGNORE.ordinal()]);
        }
    }

    public static ReconciliationReport of(String mapping, boolean applied, Guard guard, List<Change> changes) {
        return new ReconciliationReport(mapping, applied, Counts.of(changes), guard, List.copyOf(changes));
    }
}
