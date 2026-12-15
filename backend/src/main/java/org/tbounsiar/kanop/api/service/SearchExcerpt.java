// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.common.TextFold;

/**
 * A short plain-text excerpt of a description or a page body around the first query word it holds. Markdown
 * and HTML marks are dropped first, so the excerpt never carries markup; a word found only inside a mark
 * (a link's address) gives no excerpt.
 */
public final class SearchExcerpt {

    static final int BEFORE = 60;
    static final int LENGTH = 180;
    static final int WINDOW = 1024;
    private static final int EDGE = 64;
    private static final int MAX_WINDOWS = 8;
    private static final int MAX_FENCE_LINE = 200;
    private static final String ELLIPSIS = "…";

    // A fenced block (Mermaid included) is content, not a mark: its language word and its lines are kept, so a
    // word found only there still gets an excerpt. Unclosed, it runs to the end of the text, as in CommonMark.
    private static final Pattern CODE_BLOCK = Pattern.compile(
            "(?m)^[ \\t]*(`{3,}|~{3,})([^\\n]*)$(?s:(.*?))(?:^[ \\t]*\\1[`~]*[ \\t]*$|\\z)");
    // Code keeps the words of tag-like parts (`Map<String, Ledger>`, `<script>`) without their angle brackets.
    private static final Pattern TAG_IN_CODE = Pattern.compile("</?([A-Za-z][^<>]*?)/?>");
    private static final Pattern HTML_COMMENT = Pattern.compile("(?s)<!--.*?-->");
    private static final Pattern HTML_TAG = Pattern.compile("</?[A-Za-z][^>]*>");
    private static final Pattern IMAGE = Pattern.compile("!\\[([^\\]]*)]\\([^)]*\\)");
    private static final Pattern LINK = Pattern.compile("\\[([^\\]]*)]\\([^)]*\\)");
    private static final Pattern LINE_MARK = Pattern.compile("(?m)^[ \\t]{0,3}(#{1,6}|>|[-*+]|\\d+[.)])[ \\t]+");
    private static final Pattern EMPHASIS = Pattern.compile("\\*\\*|__|~~|`|\\*|\\|");
    private static final Pattern SPACES = Pattern.compile("\\s+");

    private SearchExcerpt() {
    }

    /** null when the text holds none of the folded words. */
    public static String of(String text, List<String> words) {
        if (text == null || text.isBlank() || words.isEmpty()) {
            return null;
        }
        // The mark patterns scan to the end of their input for every opening character left unclosed, which is
        // quadratic on a hostile 512 KiB body: they only ever see a bounded window around a word of the raw text.
        String folded = TextFold.foldChars(text);
        int from = 0;
        for (int window = 0; window < MAX_WINDOWS; window++) {
            int at = firstWord(folded, words, from);
            if (at < 0) {
                return null;
            }
            int start = wordStart(text, Math.max(0, at - WINDOW), at);
            int end = wordEnd(text, Math.min(text.length(), at + WINDOW), at);
            String excerpt = excerpt(plain(openFence(text, start) + text.substring(start, end)), words, start > 0,
                    end < text.length());
            if (excerpt != null) {
                return excerpt;
            }
            from = end;
        }
        return null;
    }

    private static int firstWord(String folded, List<String> words, int from) {
        int at = -1;
        for (String word : words) {
            int index = folded.indexOf(word, from);
            if (index >= 0 && (at < 0 || index < at)) {
                at = index;
            }
        }
        return at;
    }

    // Window edges move to a white space when one is near, so the window does not start or end inside a word
    // or a surrogate pair.
    private static int wordStart(String text, int start, int at) {
        if (start == 0) {
            return 0;
        }
        for (int i = start; i < Math.min(at, start + EDGE); i++) {
            if (Character.isWhitespace(text.charAt(i))) {
                return i + 1;
            }
        }
        return Character.isLowSurrogate(text.charAt(start)) ? start + 1 : start;
    }

    private static int wordEnd(String text, int end, int at) {
        if (end == text.length()) {
            return end;
        }
        for (int i = end; i > Math.max(at, end - EDGE); i--) {
            if (Character.isWhitespace(text.charAt(i - 1))) {
                return i - 1;
            }
        }
        return Character.isLowSurrogate(text.charAt(end)) ? end - 1 : end;
    }

    // The opening line of the fenced block a window starts in, so its lines are still read as code. Linear: one
    // pass over the complete lines before the window.
    private static String openFence(String text, int start) {
        String open = null;
        char mark = 0;
        int size = 0;
        int line = 0;
        while (line < start) {
            int eol = text.indexOf('\n', line);
            if (eol < 0 || eol >= start) {
                break;
            }
            int first = line;
            while (first < eol && (text.charAt(first) == ' ' || text.charAt(first) == '\t')) {
                first++;
            }
            char c = first < eol ? text.charAt(first) : 0;
            int run = 0;
            while ((c == '`' || c == '~') && first + run < eol && text.charAt(first + run) == c) {
                run++;
            }
            if (run >= 3 && open == null) {
                open = text.substring(line, Math.min(eol, line + MAX_FENCE_LINE));
                mark = c;
                size = run;
            } else if (run >= size && c == mark && open != null && text.substring(first + run, eol).isBlank()) {
                open = null;
            }
            line = eol + 1;
        }
        return open == null ? "" : open + "\n";
    }

    private static String excerpt(String plain, List<String> words, boolean cutBefore, boolean cutAfter) {
        String folded = TextFold.foldChars(plain);
        int at = -1;
        int length = 0;
        for (String word : words) {
            int index = folded.indexOf(word);
            if (index >= 0 && (at < 0 || index < at)) {
                at = index;
                length = word.length();
            }
        }
        if (at < 0) {
            return null;
        }
        int start = Math.max(0, at - BEFORE);
        if (start > 0 && plain.charAt(start - 1) != ' ') {
            int space = plain.indexOf(' ', start);
            if (space >= 0 && space < at) {
                start = space + 1;
            }
        }
        int end = Math.min(plain.length(), start + LENGTH);
        if (end < plain.length()) {
            int space = plain.lastIndexOf(' ', end);
            if (space >= at + length) {
                end = space;
            }
        }
        return (start > 0 || cutBefore ? ELLIPSIS : "") + plain.substring(start, end).strip()
                + (end < plain.length() || cutAfter ? ELLIPSIS : "");
    }

    static String plain(String text) {
        StringBuilder plain = new StringBuilder();
        Matcher block = CODE_BLOCK.matcher(text);
        int from = 0;
        while (block.find()) {
            plain.append(prose(text.substring(from, block.start()))).append(' ')
                    .append(code(block.group(2))).append(' ')
                    .append(code(block.group(3))).append(' ');
            from = block.end();
        }
        plain.append(prose(text.substring(from)));
        return SPACES.matcher(plain).replaceAll(" ").strip();
    }

    private static String code(String code) {
        return TAG_IN_CODE.matcher(code).replaceAll(" $1 ");
    }

    private static String prose(String text) {
        String plain = HTML_COMMENT.matcher(text).replaceAll(" ");
        plain = HTML_TAG.matcher(plain).replaceAll(" ");
        plain = IMAGE.matcher(plain).replaceAll("$1");
        plain = LINK.matcher(plain).replaceAll("$1");
        plain = LINE_MARK.matcher(plain).replaceAll("");
        return EMPHASIS.matcher(plain).replaceAll(match -> match.group().equals("|") ? " " : "");
    }
}
