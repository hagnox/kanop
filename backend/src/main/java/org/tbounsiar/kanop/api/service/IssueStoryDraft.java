// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.scm.ForgeIssue;

/**
 * Story fields made from a forge issue, cut to the story limits. Issue texts are untrusted: control
 * characters are dropped (line breaks of the body kept) and nothing is interpreted as markup.
 */
final class IssueStoryDraft {

    static final int MAX_NAME = 100;
    static final int MAX_DESCRIPTION = 3000;
    static final String ELLIPSIS = "…";

    private static final Pattern LINE_CONTROLS = Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]+");
    private static final Pattern BODY_CONTROLS = Pattern.compile("[\\p{Cc}\\p{Cf}&&[^\\n\\t]]+");
    private static final Pattern SPACES = Pattern.compile("\\s+");
    private static final String BUG_LABEL = "bug";

    private IssueStoryDraft() {
    }

    /** The title on one line, cut to 100 characters; "Issue #n" when empty. */
    static String name(ForgeIssue issue) {
        return cut(title(issue), MAX_NAME);
    }

    /** The name with " (#n)" kept whole, for a title another story already has. */
    static String numberedName(ForgeIssue issue) {
        String suffix = " (#" + issue.number() + ")";
        return cut(title(issue), MAX_NAME - suffix.length()) + suffix;
    }

    private static String title(ForgeIssue issue) {
        String title = line(issue.title());
        return title.isEmpty() ? "Issue #" + issue.number() : title;
    }

    /** The body cut so that the link to the issue, on the last line, always fits. */
    static String description(ForgeIssue issue) {
        String url = issue.url() == null || issue.url().length() > MAX_DESCRIPTION / 2 ? null : issue.url();
        String body = issue.body() == null ? "" : BODY_CONTROLS.matcher(issue.body().replace("\r\n", "\n")).replaceAll("")
                .strip();
        if (url == null) {
            return body.isEmpty() ? null : cut(body, MAX_DESCRIPTION);
        }
        String link = body.isEmpty() ? url : "\n\n" + url;
        return cut(body, MAX_DESCRIPTION - link.length()) + link;
    }

    /** At most 20 labels (forge order, duplicates ignoring case dropped), each cut to 50 characters; the importer keeps those of the tag catalogue. */
    static List<String> tags(ForgeIssue issue) {
        List<String> names = new ArrayList<>();
        for (String label : issue.labels()) {
            String name = line(label);
            if (!name.isEmpty()) {
                names.add(cut(name, Tags.MAX_LENGTH));
            }
        }
        return Tags.normalize(names).stream().limit(Tags.MAX_COUNT).toList();
    }

    static StoryType type(ForgeIssue issue) {
        return issue.labels().stream().anyMatch(label -> label != null && BUG_LABEL.equalsIgnoreCase(label.strip()))
                ? StoryType.DEFECT : StoryType.USER_STORY;
    }

    /** One line: control characters dropped, whitespace runs made one space, trimmed. */
    static String line(String text) {
        if (text == null) {
            return "";
        }
        return SPACES.matcher(LINE_CONTROLS.matcher(text).replaceAll(" ")).replaceAll(" ").strip();
    }

    /** Cut to max characters with an ellipsis when longer, never inside a surrogate pair. */
    static String cut(String text, int max) {
        if (text.length() <= max) {
            return text;
        }
        int end = max - ELLIPSIS.length();
        if (Character.isHighSurrogate(text.charAt(end - 1))) {
            end--;
        }
        return text.substring(0, end).stripTrailing() + ELLIPSIS;
    }
}
