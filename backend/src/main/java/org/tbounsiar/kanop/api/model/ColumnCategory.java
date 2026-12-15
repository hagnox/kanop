// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/**
 * Workflow meaning of a board column: rules and reports only see the category, so a custom column
 * (for example "Test" in IN_PROGRESS) never changes what counts as finished.
 */
public enum ColumnCategory {
    TODO,
    IN_PROGRESS,
    DONE
}
