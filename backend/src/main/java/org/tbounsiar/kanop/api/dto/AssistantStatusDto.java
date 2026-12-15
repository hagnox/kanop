// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/**
 * What the assistant panel needs before a message is sent: whether the assistant is on, whether it may work on the
 * page's project (null without one, or when the assistant is off) and whether the usage cap is reached, with the
 * instant the count starts again (null below the cap).
 */
public record AssistantStatusDto(boolean enabled, Boolean projectAllowed, boolean capReached, Instant resetsAt) {

    public static AssistantStatusDto off() {
        return new AssistantStatusDto(false, null, false, null);
    }
}
