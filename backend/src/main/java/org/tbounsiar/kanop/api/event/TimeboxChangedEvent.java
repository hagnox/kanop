// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

public record TimeboxChangedEvent(Kind kind, Change change, Long projectId, Long timeboxId, Object timebox,
                                  Long actorId) {

    public enum Kind {
        SPRINT, RELEASE
    }

    public enum Change {
        ACTIVATED, CLOSED
    }
}
