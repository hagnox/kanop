// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;

public record TaskStateRequest(@NotNull TaskState state, @Min(1) Integer rank, Long columnId, Long storyId,
                               TaskType type) {
}
