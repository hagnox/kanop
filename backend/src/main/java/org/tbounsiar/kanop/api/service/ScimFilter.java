// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.api.exception.ScimException;

/**
 * The only filter form directories send to find a resource before creating it: {@code attribute eq "value"}
 * (RFC 7644 section 3.4.2.2). Attribute names and the operator are case-insensitive; anything else is refused
 * with invalidFilter rather than ignored, so a directory never takes an unfiltered list for a match.
 */
record ScimFilter(String attribute, String value) {

    private static final Pattern EQUALS = Pattern.compile(
            "^\\s*([A-Za-z][\\w.:-]*+)\\s++(?i:eq)\\s++\"((?:[^\"\\\\]++|\\\\.)*+)\"\\s*+$");
    private static final int MAX_LENGTH = 1024;
    private static final Pattern ESCAPE = Pattern.compile("\\\\(.)");

    /** null when the request has no filter. */
    static ScimFilter parse(String filter, String schema, Set<String> attributes) {
        if (filter == null || filter.isBlank()) {
            return null;
        }
        Matcher matcher = EQUALS.matcher(filter);
        if (filter.length() > MAX_LENGTH || !matcher.matches()) {
            throw ScimException.badRequest(ScimException.INVALID_FILTER,
                    "Only filters of the form attribute eq \"value\" are supported");
        }
        String attribute = ScimPaths.withoutSchema(matcher.group(1), schema);
        String known = attributes.stream().filter(name -> name.equalsIgnoreCase(attribute)).findFirst()
                .orElseThrow(() -> ScimException.badRequest(ScimException.INVALID_FILTER,
                        "Filtering is supported on " + String.join(", ", attributes.stream().sorted().toList())));
        return new ScimFilter(known, ESCAPE.matcher(matcher.group(2)).replaceAll("$1"));
    }

    String lowercaseValue() {
        return value.toLowerCase(Locale.ROOT);
    }
}
