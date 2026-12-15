// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** parentId null: to the root. rank: 1 is the first sibling. */
public record MoveDocPageRequest(Long parentId, @NotNull @Min(1) Integer rank) {
}
