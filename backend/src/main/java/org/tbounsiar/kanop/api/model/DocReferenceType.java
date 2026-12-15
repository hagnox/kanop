// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** The kinds of item a page body can cite, with the letter that follows the project key in the reference. */
public enum DocReferenceType {
    STORY(""),
    TASK("T"),
    FEATURE("F"),
    DOC_PAGE("D");

    private final String letter;

    DocReferenceType(String letter) {
        this.letter = letter;
    }

    public String letter() {
        return letter;
    }

    public static DocReferenceType ofLetter(String letter) {
        for (DocReferenceType type : values()) {
            if (type.letter.equals(letter)) {
                return type;
            }
        }
        throw new IllegalArgumentException("Unknown reference letter " + letter);
    }
}
