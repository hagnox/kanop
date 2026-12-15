// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.RetrospectiveActionKind;
import org.tbounsiar.kanop.api.model.TaskType;

/**
 * {@code taskType}: URGENT (default) or RECURRENT, for a TASK only. {@code name} defaults to the start of the
 * card's text.
 */
public record RetrospectiveActionRequest(@NotNull RetrospectiveActionKind kind, TaskType taskType,
                                         @Size(max = 100) String name) {
}
