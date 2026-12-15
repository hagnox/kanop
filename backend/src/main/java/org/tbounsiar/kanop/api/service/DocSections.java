// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Splits a Markdown page body into sections and replaces fragments of it. A section runs from an ATX heading to the
 * next heading of the same or a higher level, so it holds its subsections; headings inside fenced code are text.
 * Setext headings and headings inside quotes or list items are not section boundaries, but they are numbered with
 * the others for the anchors, as the page view numbers every heading it renders. The text before the first section
 * (the whole body when there is none) is the intro: level 0, no heading, anchor {@code intro}.
 */
public final class DocSections {

    private static final Pattern HEADING = Pattern.compile("^ {0,3}(#{1,6})(?:[ \\t]+(.*?))?[ \\t]*$");
    private static final Pattern CLOSING_HASHES = Pattern.compile("(?:^|[ \\t]+)#+$");
    private static final Pattern LINE = Pattern.compile("[^\\r\\n]*(?:\\r\\n|\\r|\\n)?");
    private static final Pattern IMAGE = Pattern.compile("!\\[[^\\]]*]\\([^)]*\\)");
    private static final Pattern LINK = Pattern.compile("\\[([^\\]]*)]\\([^)]*\\)");
    private static final Pattern CONTAINER = Pattern.compile("^ {0,3}(?:>[ \\t]?|[-*+][ \\t]+|[0-9]{1,9}[.)][ \\t]+)+");
    private static final Pattern SETEXT = Pattern.compile("^ {0,3}(=+|-+)$");
    private static final Pattern THEMATIC_OR_TABLE = Pattern.compile("^ {0,3}(?:[-*_][ \\t]*){3,}$|\\|");
    private static final Pattern INLINE_MARKERS =
            Pattern.compile("[*`]+|~~|(?<![\\p{L}\\p{N}])_+|_+(?![\\p{L}\\p{N}])");
    private static final Pattern ESCAPE = Pattern.compile("\\\\(\\p{Punct})");
    private static final Pattern NOT_SLUG = Pattern.compile("[^\\p{L}\\p{N}\\s-]", Pattern.UNICODE_CHARACTER_CLASS);
    private static final Pattern SPACES = Pattern.compile("\\s+", Pattern.UNICODE_CHARACTER_CLASS);
    private static final Pattern LEADING_BLANK_LINES = Pattern.compile("\\A(?:[ \\t]*(?:\\r\\n|\\r|\\n))+");
    private static final Pattern LINE_BREAK = Pattern.compile("\\r\\n|\\r|\\n");
    private static final Pattern TRAILING_HASHES = Pattern.compile("(^|[ \\t])(#+)$");

    /** {@code text} is the exact part of the body, heading line included, from {@code start} to {@code end}. */
    public record Section(String heading, int level, String anchor, String text, int start, int end) {
    }

    // boundary: a top-level ATX heading, which starts a section; the others only take part in the numbering.
    private record Heading(String text, int level, int start, boolean boundary) {
    }

    private static final String ANCHOR_PREFIX = "kn-md-";
    private static final String INTRO_ANCHOR = "intro";

    private DocSections() {
    }

    /** The sections of a body in order: the intro when there is one, then one per ATX heading outside fenced code. */
    public static List<Section> sections(String body) {
        if (body == null || body.isEmpty()) {
            return List.of();
        }
        List<Heading> all = headings(body);
        List<String> allAnchors = anchors(all.stream().map(Heading::text).toList());
        List<Heading> headings = new ArrayList<>();
        List<String> anchors = new ArrayList<>();
        for (int index = 0; index < all.size(); index++) {
            if (all.get(index).boundary()) {
                headings.add(all.get(index));
                anchors.add(allAnchors.get(index));
            }
        }
        List<Section> sections = new ArrayList<>(headings.size() + 1);
        int introEnd = headings.isEmpty() ? body.length() : headings.get(0).start();
        if (!body.substring(0, introEnd).isBlank()) {
            sections.add(new Section("", 0, INTRO_ANCHOR, body.substring(0, introEnd), 0, introEnd));
        }
        for (int index = 0; index < headings.size(); index++) {
            Heading heading = headings.get(index);
            int end = body.length();
            for (int next = index + 1; next < headings.size(); next++) {
                if (headings.get(next).level() <= heading.level()) {
                    end = headings.get(next).start();
                    break;
                }
            }
            sections.add(new Section(heading.text(), heading.level(), anchors.get(index),
                    body.substring(heading.start(), end), heading.start(), end));
        }
        return sections;
    }

    /**
     * The section whose anchor is {@code name} (as in a page URL: with or without the page view's {@code kn-md-}
     * prefix, percent-encoded or not), else the first whose heading is {@code name} ignoring case. The intro is found
     * by {@code intro} without the prefix only: {@code kn-md-intro} is the id of a heading titled "Intro".
     */
    public static Optional<Section> find(String body, String name) {
        String wanted = decoded(name);
        boolean headingId = wanted.startsWith(ANCHOR_PREFIX);
        String anchor = headingId ? wanted.substring(ANCHOR_PREFIX.length()) : wanted;
        List<Section> sections = sections(body).stream()
                .filter(section -> !(headingId && section.level() == 0)).toList();
        return sections.stream().filter(section -> section.anchor().equals(anchor)).findFirst()
                .or(() -> sections.stream()
                        .filter(section -> section.level() > 0 && section.heading().equalsIgnoreCase(anchor))
                        .findFirst());
    }

    private static String decoded(String name) {
        String wanted = name == null ? "" : name.strip();
        try {
            return URLDecoder.decode(wanted.replace("+", "%2B"), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException malformed) {
            // Not percent-encoded: taken as written.
            return wanted;
        }
    }

    /** The body with its only occurrence of {@code original} replaced; empty when it occurs zero or several times. */
    public static Optional<String> replaceOnce(String body, String original, String replacement) {
        int first = body.indexOf(original);
        if (original.isEmpty() || first < 0 || body.indexOf(original, first + 1) >= 0) {
            return Optional.empty();
        }
        return Optional.of(body.substring(0, first) + replacement + body.substring(first + original.length()));
    }

    /**
     * Where a section goes after {@code after}: the end of the body when {@code after} is empty, else the end of the
     * only occurrence of {@code after}, which must be a whole section of the body (the intro included). Empty when
     * it is absent, repeated, or no longer a whole section (text or a subsection was added to it): then the section
     * it was read from changed.
     */
    public static OptionalInt insertionPoint(String body, String after) {
        if (after == null || after.isEmpty()) {
            return OptionalInt.of(body.length());
        }
        int first = body.indexOf(after);
        if (first < 0 || body.indexOf(after, first + 1) >= 0) {
            return OptionalInt.empty();
        }
        int end = first + after.length();
        return sections(body).stream().anyMatch(section -> section.start() == first && section.end() == end)
                ? OptionalInt.of(end) : OptionalInt.empty();
    }

    /**
     * The body with {@code section} inserted at {@code at}, separated from the text around it by blank lines and
     * written with the line breaks of the body.
     */
    public static String insert(String body, int at, String section) {
        String newline = body.contains("\r\n") ? "\r\n" : "\n";
        String before = body.substring(0, at);
        String rest = body.substring(at);
        String separator = before.isEmpty() || before.endsWith(newline + newline) ? ""
                : before.endsWith("\n") ? newline : newline + newline;
        return before + separator + LINE_BREAK.matcher(section).replaceAll(newline) + (rest.isEmpty() ? "" : newline)
                + rest;
    }

    /**
     * The Markdown of a new section: an ATX heading line, then a blank line and the text when there is one. Hashes
     * ending the heading are escaped, else they would read as its closing sequence and vanish.
     */
    public static String markdown(int level, String heading, String text) {
        String content = text == null ? "" : LEADING_BLANK_LINES.matcher(text).replaceFirst("").stripTrailing();
        String title = TRAILING_HASHES.matcher(heading.strip()).replaceFirst("$1\\\\$2");
        return "#".repeat(level) + " " + title + "\n" + (content.isBlank() ? "" : "\n" + content + "\n");
    }

    /** Whether a code block is still open at the end of the text. */
    public static boolean leavesFenceOpen(String text) {
        if (text == null) {
            return false;
        }
        String fence = null;
        Matcher lines = LINE.matcher(text);
        while (lines.find() && lines.start() < text.length()) {
            String line = lines.group().stripTrailing();
            if (fence == null) {
                fence = MarkdownFences.opening(line);
            } else if (MarkdownFences.closes(line, fence)) {
                fence = null;
            }
        }
        return fence != null;
    }

    /**
     * The anchor of a heading text as the page view computes it: lower case, letters, digits, spaces turned to
     * dashes and other dashes kept.
     */
    public static String slug(String text) {
        String lower = text.strip().toLowerCase(Locale.ROOT);
        return SPACES.matcher(NOT_SLUG.matcher(lower).replaceAll("")).replaceAll("-");
    }

    // A repeated slug gets -1, -2... in page order, an empty one is "section", like the page view's heading ids.
    private static List<String> anchors(List<String> texts) {
        Map<String, Integer> seen = new HashMap<>();
        List<String> anchors = new ArrayList<>(texts.size());
        for (String text : texts) {
            String slug = slug(text);
            if (slug.isEmpty()) {
                slug = "section";
            }
            int count = seen.merge(slug, 1, Integer::sum) - 1;
            anchors.add(count == 0 ? slug : slug + "-" + count);
        }
        return anchors;
    }

    private static List<Heading> headings(String body) {
        List<Heading> headings = new ArrayList<>();
        String fence = null;
        StringBuilder paragraph = new StringBuilder();
        int paragraphStart = 0;
        Matcher lines = LINE.matcher(body);
        while (lines.find() && lines.start() < body.length()) {
            String line = lines.group().stripTrailing();
            if (fence != null) {
                if (MarkdownFences.closes(line, fence)) {
                    fence = null;
                }
                continue;
            }
            String opening = MarkdownFences.opening(line);
            if (opening != null) {
                fence = opening;
                paragraph.setLength(0);
                continue;
            }
            Matcher container = CONTAINER.matcher(line);
            boolean nested = container.find();
            Matcher heading = HEADING.matcher(nested ? line.substring(container.end()) : line);
            if (heading.matches()) {
                headings.add(new Heading(headingText(heading.group(2)), heading.group(1).length(), lines.start(),
                        !nested));
                paragraph.setLength(0);
                continue;
            }
            Matcher setext = SETEXT.matcher(line);
            if (setext.matches() && !paragraph.isEmpty()) {
                headings.add(new Heading(headingText(paragraph.toString()), setext.group(1).charAt(0) == '=' ? 1 : 2,
                        paragraphStart, false));
                paragraph.setLength(0);
                continue;
            }
            if (line.isBlank() || nested || THEMATIC_OR_TABLE.matcher(line).find()) {
                paragraph.setLength(0);
                continue;
            }
            if (paragraph.isEmpty()) {
                paragraphStart = lines.start();
            } else {
                paragraph.append(' ');
            }
            paragraph.append(line.strip());
        }
        return headings;
    }

    // The text the page view shows for a heading (its textContent): closing hashes, images, link targets and
    // emphasis markers dropped.
    private static String headingText(String raw) {
        if (raw == null) {
            return "";
        }
        String text = CLOSING_HASHES.matcher(raw).replaceFirst("");
        text = IMAGE.matcher(text).replaceAll("");
        text = LINK.matcher(text).replaceAll("$1");
        text = INLINE_MARKERS.matcher(text).replaceAll("");
        return ESCAPE.matcher(text).replaceAll("$1").strip();
    }
}
