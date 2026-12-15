// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

/** A page of issues to read: state filter, one label or null, page from 1; maxBytes caps the forge answer. */
public record IssueQuery(IssueFilter state, String label, int page, int perPage, int maxBytes) {

    public enum IssueFilter {
        OPEN, CLOSED, ALL
    }
}
