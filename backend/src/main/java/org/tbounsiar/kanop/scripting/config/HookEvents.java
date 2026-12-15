// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.util.Set;

public final class HookEvents {

    public static final Set<String> ALL = Set.of(
            "story.created", "story.updated", "story.deleted", "story.stateChanged",
            "task.created", "task.updated", "task.deleted", "task.stateChanged",
            "feature.created", "feature.updated", "feature.deleted",
            "sprint.activated", "sprint.closed", "release.activated", "release.closed",
            "comment.added");

    // Validation hooks run inside the caller's transaction, so only on events a user request
    // directly causes and can be refused.
    public static final Set<String> SYNC_ALLOWED = Set.of(
            "story.created", "story.updated", "task.created", "task.updated", "feature.created", "feature.updated");

    private HookEvents() {
    }
}
