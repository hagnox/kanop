// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.RetrospectiveActionKind;

/** The task or story a card was turned into; {@code sprintId} is the task's sprint, null for a story. */
public record RetrospectiveActionDto(RetrospectiveActionKind kind, Long id, int uid, String name, Long sprintId) {
}
