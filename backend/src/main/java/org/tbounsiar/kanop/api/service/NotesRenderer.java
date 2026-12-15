// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.api.model.NotesFormat;

/**
 * Replaces the {@code {name}} placeholders of a notes template. Only values are escaped, for the format, so a story
 * name cannot add markup or a Markdown link (a bare URL in a name may still be autolinked by the reader); the
 * template text is the Product Owner's and stays as written. There is no expression language (the legacy Groovy
 * templates ran any script). An unknown placeholder is kept as typed.
 */
final class NotesRenderer {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{([a-zA-Z]+\\.[a-zA-Z]+)}");
    private static final Pattern MARKDOWN_SPECIAL = Pattern.compile("[\\\\`*_\\[\\]<>#|]");

    private NotesRenderer() {
    }

    /** urls: names whose values are links built by Kanop, left unescaped in Markdown so the link works. */
    static String render(String text, Map<String, String> values, Set<String> urls, NotesFormat format) {
        Matcher matcher = PLACEHOLDER.matcher(text);
        StringBuilder rendered = new StringBuilder();
        while (matcher.find()) {
            String name = matcher.group(1);
            String value = values.get(name);
            String replacement = value == null ? matcher.group() : escape(value, urls.contains(name), format);
            matcher.appendReplacement(rendered, Matcher.quoteReplacement(replacement));
        }
        matcher.appendTail(rendered);
        return rendered.toString();
    }

    static String escape(String value, boolean url, NotesFormat format) {
        return switch (format) {
            case HTML -> value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                    .replace("\"", "&quot;").replace("'", "&#39;");
            case MARKDOWN -> url ? value : MARKDOWN_SPECIAL.matcher(value).replaceAll("\\\\$0");
        };
    }
}
