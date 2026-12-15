// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** Output format of generated notes: decides how story values are escaped and the file extension. */
public enum NotesFormat {
    MARKDOWN("md"),
    HTML("html");

    private final String extension;

    NotesFormat(String extension) {
        this.extension = extension;
    }

    public String extension() {
        return extension;
    }
}
