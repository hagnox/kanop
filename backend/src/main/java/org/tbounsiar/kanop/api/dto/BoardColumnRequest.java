// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.ColumnCategory;

public record BoardColumnRequest(
        @NotBlank @Size(max = BoardColumn.MAX_NAME_LENGTH) String name,
        @NotNull ColumnCategory category,
        @Min(1) Integer wipLimit) {
}
