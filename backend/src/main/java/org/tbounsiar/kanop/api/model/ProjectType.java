// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** The method a project follows: Scrum (releases, sprints, task board) or Kanban (continuous flow). */
public enum ProjectType {
    SCRUM(BoardType.SCRUM),
    KANBAN(BoardType.KANBAN);

    private final BoardType board;

    ProjectType(BoardType board) {
        this.board = board;
    }

    public BoardType board() {
        return board;
    }
}
