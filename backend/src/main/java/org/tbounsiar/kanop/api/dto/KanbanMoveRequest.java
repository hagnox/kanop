// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record KanbanMoveRequest(@NotNull Long columnId, @Min(1) Integer rank) {
}
