// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.KanbanMoveRequest;
import org.tbounsiar.kanop.api.model.BoardType;
import org.tbounsiar.kanop.api.model.ColumnCategory;

/** Moves for forge events: a Kanban story goes to the first column of a category, by the board's rules. */
@Component
@RequiredArgsConstructor
class KanbanMoves {

    private final KanbanService kanban;
    private final BoardColumnService columns;

    void toFirstColumn(Long projectId, Long storyId, ColumnCategory category) {
        Long column = columns.firstOf(projectId, BoardType.KANBAN, category).getId();
        kanban.move(projectId, storyId, new KanbanMoveRequest(column, null));
    }
}
