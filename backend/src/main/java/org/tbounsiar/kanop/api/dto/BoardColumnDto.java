// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.BoardColumn;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ColumnCategory;

public record BoardColumnDto(Long id, BoardType board, String name, ColumnCategory category, int position,
                             Integer wipLimit) {

    public static BoardColumnDto of(BoardColumn column) {
        return new BoardColumnDto(column.getId(), column.getBoard(), column.getName(), column.getCategory(),
                column.getPosition(), column.getWipLimit());
    }
}
