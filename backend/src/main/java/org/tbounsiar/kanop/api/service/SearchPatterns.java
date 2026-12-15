// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/** LIKE patterns for repository queries declaring {@code escape '\'}: user wildcards match literally. */
public final class SearchPatterns {

    public static final int MIN_QUERY_LENGTH = 2;

    private SearchPatterns() {
    }

    public static String contains(String query) {
        if (query == null || query.trim().length() < MIN_QUERY_LENGTH) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The query must contain at least " + MIN_QUERY_LENGTH + " characters");
        }
        return anywhere(query.trim());
    }

    public static String anywhere(String text) {
        return "%" + escape(text) + "%";
    }

    public static String prefix(String term) {
        return escape(term == null ? "" : term.strip()) + "%";
    }

    private static String escape(String text) {
        return text.toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
