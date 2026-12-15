// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.dto.SearchItemType;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.TextFold;

/**
 * A global search query: the folded words every matching name contains, plus the uid it names when it
 * reads as a reference ({@code KAN-12} a story, {@code KAN-T12} a task, the default reference patterns
 * with the project key, {@code KAN-F4} a feature, {@code KAN-D4} a documentation page) or as a bare number ({@code 12} or {@code #12}, any item with that uid).
 */
public record SearchQuery(String folded, List<String> words, String projectKey, Integer uid, SearchItemType kind) {

    public static final int MAX_LENGTH = 100;
    public static final int MAX_WORDS = 5;

    private static final Pattern REFERENCE = Pattern.compile("([A-Z0-9]*[A-Z][A-Z0-9]*)-([TFD]?)([0-9]{1,9})");
    private static final Pattern NUMBER = Pattern.compile("#?([0-9]{1,9})");

    public static SearchQuery parse(String raw) {
        String text = raw == null ? "" : raw.strip();
        if (text.length() < SearchPatterns.MIN_QUERY_LENGTH || text.length() > MAX_LENGTH) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The query must contain " + SearchPatterns.MIN_QUERY_LENGTH + " to " + MAX_LENGTH + " characters");
        }
        String folded = TextFold.fold(text.replaceAll("\\s+", " "));
        List<String> words = Arrays.stream(folded.split(" ")).distinct().limit(MAX_WORDS).toList();
        Matcher reference = REFERENCE.matcher(text.toUpperCase(Locale.ROOT));
        if (reference.matches()) {
            return new SearchQuery(folded, words, reference.group(1), Integer.valueOf(reference.group(3)),
                    kind(reference.group(2)));
        }
        Matcher number = NUMBER.matcher(text);
        Integer uid = number.matches() ? Integer.valueOf(number.group(1)) : null;
        return new SearchQuery(folded, words, null, uid, null);
    }

    private static SearchItemType kind(String letter) {
        return switch (letter) {
            case "T" -> SearchItemType.TASK;
            case "F" -> SearchItemType.FEATURE;
            case "D" -> SearchItemType.DOC_PAGE;
            default -> SearchItemType.STORY;
        };
    }

    /** The uid searched among items of this type (a reference names one type, a bare number all), else null. */
    public Integer uidFor(SearchItemType type) {
        if (uid == null) {
            return null;
        }
        return kind == null || kind == type ? uid : null;
    }
}
