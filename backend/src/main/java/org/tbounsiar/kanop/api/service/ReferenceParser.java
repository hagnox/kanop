// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds story and task references (uids) in commit messages, branch names and review titles,
 * following the project patterns. Matching ignores case; a reference must not be glued to a
 * preceding letter or digit, nor followed by a digit. Task references are taken first and blanked
 * out, so a story pattern that is a prefix of the task pattern never reads a task as a story. A task
 * reference right after a closing keyword ("fixes KAN-T3", "Closes: KAN-T3") closes that task.
 */
public final class ReferenceParser {

    public static final String PREFIX = "{prefix}";
    public static final String UID = "{uid}";
    private static final int MAX_REFERENCES = 50;
    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

    public record References(Set<Integer> stories, Set<Integer> tasks) {

        public boolean isEmpty() {
            return stories.isEmpty() && tasks.isEmpty();
        }
    }

    private final Pattern story;
    private final Pattern task;
    private final Pattern closing;

    private ReferenceParser(Pattern story, Pattern task, Pattern closing) {
        this.story = story;
        this.task = task;
        this.closing = closing;
    }

    /** IllegalArgumentException with a user-facing message when the patterns are unusable. */
    public static ReferenceParser of(String prefix, String storyPattern, String taskPattern) {
        return of(prefix, storyPattern, taskPattern, List.of());
    }

    /** As {@link #of(String, String, String)}, also reading the task references closed by one of the keywords. */
    public static ReferenceParser of(String prefix, String storyPattern, String taskPattern,
                                     Collection<String> closingKeywords) {
        String taskRegex = regex(taskPattern, prefix);
        Pattern closing = closingKeywords.isEmpty() ? null : Pattern.compile("(?<![\\p{L}\\p{N}])(?:"
                + closingKeywords.stream().map(Pattern::quote).collect(Collectors.joining("|"))
                + ")(?:\\s*:\\s*|\\s+)" + taskRegex, FLAGS);
        ReferenceParser parser = new ReferenceParser(Pattern.compile(regex(storyPattern, prefix), FLAGS),
                Pattern.compile(taskRegex, FLAGS), closing);
        References fromStory = parser.parse(render(storyPattern, prefix, 12));
        References fromTask = parser.parse(render(taskPattern, prefix, 34));
        if (!fromStory.stories().equals(Set.of(12)) || !fromStory.tasks().isEmpty()
                || !fromTask.tasks().equals(Set.of(34)) || !fromTask.stories().isEmpty()) {
            throw new IllegalArgumentException("The story and task patterns must not match each other's references");
        }
        return parser;
    }

    public References parse(String... texts) {
        Set<Integer> stories = new LinkedHashSet<>();
        Set<Integer> tasks = new LinkedHashSet<>();
        for (String text : texts) {
            if (text == null || text.isEmpty()) {
                continue;
            }
            StringBuilder rest = new StringBuilder(text);
            collect(task.matcher(text), tasks, rest);
            collect(story.matcher(rest), stories, null);
        }
        return new References(stories, tasks);
    }

    /** Uids of the task references that follow a closing keyword. */
    public Set<Integer> closedTasks(String text) {
        Set<Integer> closed = new LinkedHashSet<>();
        if (closing != null && text != null && !text.isEmpty()) {
            collect(closing.matcher(text), closed, null);
        }
        return closed;
    }

    private static void collect(Matcher matcher, Set<Integer> found, StringBuilder blank) {
        while (matcher.find() && found.size() < MAX_REFERENCES) {
            found.add(Integer.parseInt(matcher.group(1)));
            if (blank != null) {
                for (int index = matcher.start(); index < matcher.end(); index++) {
                    blank.setCharAt(index, ' ');
                }
            }
        }
    }

    private static String regex(String template, String prefix) {
        if (occurrences(template, UID) != 1 || occurrences(template, PREFIX) > 1) {
            throw new IllegalArgumentException("A pattern contains {uid} once and {prefix} at most once");
        }
        StringBuilder regex = new StringBuilder("(?<![\\p{L}\\p{N}])");
        int index = 0;
        while (index < template.length()) {
            if (template.startsWith(PREFIX, index)) {
                regex.append(Pattern.quote(prefix));
                index += PREFIX.length();
            } else if (template.startsWith(UID, index)) {
                regex.append("([0-9]{1,9})");
                index += UID.length();
            } else {
                int next = nextPlaceholder(template, index);
                regex.append(Pattern.quote(template.substring(index, next)));
                index = next;
            }
        }
        regex.append("(?![0-9])");
        return regex.toString();
    }

    /** The reference of item uid in a pattern, e.g. "KAN-12". */
    public static String format(String template, String prefix, int uid) {
        return template.replace(PREFIX, prefix).replace(UID, String.valueOf(uid));
    }

    private static String render(String template, String prefix, int uid) {
        return "x " + format(template, prefix, uid).toLowerCase(Locale.ROOT) + " y";
    }

    private static int nextPlaceholder(String template, int from) {
        int prefix = template.indexOf(PREFIX, from);
        int uid = template.indexOf(UID, from);
        int next = template.length();
        if (prefix >= 0) {
            next = Math.min(next, prefix);
        }
        if (uid >= 0) {
            next = Math.min(next, uid);
        }
        return next;
    }

    private static int occurrences(String text, String token) {
        int count = 0;
        for (int index = text.indexOf(token); index >= 0; index = text.indexOf(token, index + token.length())) {
            count++;
        }
        return count;
    }
}
