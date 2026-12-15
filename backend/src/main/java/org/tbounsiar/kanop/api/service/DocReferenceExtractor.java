// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.api.model.DocReferenceType;

/**
 * Finds the item references of a Markdown page body: {@code KAN-12} (story), {@code KAN-T12} (task),
 * {@code KAN-F3} (feature) and {@code KAN-D4} (page), with the project key in capitals as written in Kanop. Fenced
 * code blocks and inline code spans are skipped, as the page view leaves references there as text; a fence counts at
 * any indent and after quote markers, so that fences in list items and quotes are skipped too (indented code blocks
 * are not). A reference right after a slash is part of a path or URL, not a reference. Unlike
 * {@link ReferenceParser}, the pattern is fixed: the per-project SCM patterns only apply to commits and branches.
 */
public final class DocReferenceExtractor {

    /** Most distinct references kept from one body, and resolved in one call. */
    public static final int MAX_REFERENCES = 200;

    private static final String REFERENCE =
            "(?=[A-Z0-9]{0,9}[A-Z])([A-Z0-9]{1,10})-([TFD]?)([0-9]{1,9})";
    private static final Pattern IN_TEXT =
            Pattern.compile("(?<![\\p{L}\\p{N}_/-])" + REFERENCE + "(?![\\p{L}\\p{N}_])");
    private static final Pattern WHOLE = Pattern.compile(REFERENCE);
    private static final Pattern QUOTE = Pattern.compile("^ {0,3}(?:> ?)+");
    private static final Pattern BACKTICKS = Pattern.compile("`+");

    public record Reference(String projectKey, DocReferenceType type, int uid) {

        public String text() {
            return projectKey + "-" + type.letter() + uid;
        }
    }

    private DocReferenceExtractor() {
    }

    /** The distinct references of a body in their order of appearance, at most {@link #MAX_REFERENCES}. */
    public static List<Reference> extract(String markdown) {
        Set<Reference> found = new LinkedHashSet<>();
        if (markdown == null || markdown.isEmpty()) {
            return List.of();
        }
        StringBuilder paragraph = new StringBuilder();
        String fence = null;
        for (String source : markdown.split("\\R", -1)) {
            String line = QUOTE.matcher(source).replaceFirst("");
            if (fence != null) {
                if (MarkdownFences.closes(line, fence)) {
                    fence = null;
                }
                continue;
            }
            String opening = MarkdownFences.opening(line);
            if (opening != null) {
                scan(paragraph, found);
                fence = opening;
                continue;
            }
            if (line.isBlank()) {
                scan(paragraph, found);
            } else {
                paragraph.append(line).append('\n');
            }
            if (found.size() >= MAX_REFERENCES) {
                break;
            }
        }
        scan(paragraph, found);
        return found.stream().limit(MAX_REFERENCES).toList();
    }

    /** The reference a whole string names, as sent by a client (no surrounding text, exact case). */
    public static Optional<Reference> parse(String text) {
        Matcher matcher = text == null ? null : WHOLE.matcher(text);
        if (matcher == null || !matcher.matches()) {
            return Optional.empty();
        }
        return Optional.of(reference(matcher));
    }

    // Inline code spans: a run of n backticks up to the next run of exactly n backticks in the same paragraph;
    // an unmatched run is plain text.
    private static void scan(StringBuilder paragraph, Set<Reference> found) {
        String text = paragraph.toString();
        paragraph.setLength(0);
        List<int[]> runs = new ArrayList<>();
        Matcher backticks = BACKTICKS.matcher(text);
        while (backticks.find()) {
            runs.add(new int[] {backticks.start(), backticks.end()});
        }
        int[] closings = closingRuns(runs);
        int position = 0;
        int run = 0;
        while (run < runs.size()) {
            int closing = closings[run];
            if (closing < 0) {
                run++;
                continue;
            }
            collect(text.substring(position, runs.get(run)[0]), found);
            position = runs.get(closing)[1];
            run = closing + 1;
        }
        collect(text.substring(position), found);
    }

    // For each run, the index of the next run of the same length, or -1: one pass from the end, so a paragraph full
    // of unmatched runs stays linear.
    private static int[] closingRuns(List<int[]> runs) {
        int[] closings = new int[runs.size()];
        Map<Integer, Integer> nextByLength = new HashMap<>();
        for (int index = runs.size() - 1; index >= 0; index--) {
            int length = runs.get(index)[1] - runs.get(index)[0];
            closings[index] = nextByLength.getOrDefault(length, -1);
            nextByLength.put(length, index);
        }
        return closings;
    }

    private static void collect(String text, Set<Reference> found) {
        Matcher matcher = IN_TEXT.matcher(text);
        while (matcher.find() && found.size() < MAX_REFERENCES) {
            found.add(reference(matcher));
        }
    }

    private static Reference reference(Matcher matcher) {
        return new Reference(matcher.group(1), DocReferenceType.ofLetter(matcher.group(2)),
                Integer.parseInt(matcher.group(3)));
    }
}
