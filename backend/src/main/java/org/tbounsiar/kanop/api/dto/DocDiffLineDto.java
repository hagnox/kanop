// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * One line of a version diff. oldNumber and newNumber are 1-based and null where they do not apply; a SKIPPED
 * line stands for count unchanged lines folded away (count is null on the other kinds).
 * An OMITTED line ends a diff cut at its line limit: count is the number of lines left out.
 */
public record DocDiffLineDto(Kind kind, Integer oldNumber, Integer newNumber, String text, Integer count) {

    public enum Kind {
        SAME, ADDED, REMOVED, SKIPPED, OMITTED
    }
}
