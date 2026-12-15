// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import java.util.List;

/** The columns of a retrospective board, fixed when the board is opened. */
public enum RetrospectiveTemplate {

    KEEP_IMPROVE_IDEAS(List.of("keep", "improve", "ideas")),
    START_STOP_CONTINUE(List.of("start", "stop", "continue"));

    private final List<String> columns;

    RetrospectiveTemplate(List<String> columns) {
        this.columns = columns;
    }

    public List<String> columns() {
        return columns;
    }
}
