// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fenced code blocks of a Markdown body, line by line. A fence counts at any indent so that fences in list items are
 * found too (indented code blocks are not); callers strip quote markers first when they want fences in quotes.
 */
final class MarkdownFences {

    private static final Pattern FENCE = Pattern.compile("^\\s*(`{3,}|~{3,})");

    private MarkdownFences() {
    }

    /** The fence marker ({@code ```} or {@code ~~~}, with its length) a line opens, or null. */
    static String opening(String line) {
        Matcher opening = FENCE.matcher(line);
        if (!opening.find()) {
            return null;
        }
        String marker = opening.group(1);
        // CommonMark: an info string after backticks cannot contain a backtick.
        return marker.charAt(0) == '~' || line.indexOf('`', opening.end()) < 0 ? marker : null;
    }

    static boolean closes(String line, String fence) {
        String marker = line.strip();
        char kind = fence.charAt(0);
        return marker.length() >= fence.length() && marker.chars().allMatch(c -> c == kind);
    }
}
