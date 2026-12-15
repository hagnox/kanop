// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * One error or warning of an import preview: {@code code} and {@code params} for a client that translates it,
 * {@code text} in English for the others.
 */
public record ImportMessage(ImportIssue code, Map<String, Object> params, String text) {

    private static final Pattern PARAM = Pattern.compile("\\{(\\w+)}");

    /** {@code params}: names and values, alternately, in the order of the template. */
    public static ImportMessage of(ImportIssue code, Object... params) {
        Map<String, Object> values = new LinkedHashMap<>();
        for (int index = 0; index + 1 < params.length; index += 2) {
            values.put((String) params[index], params[index + 1]);
        }
        return of(code, values);
    }

    public static ImportMessage of(ImportIssue code, Map<String, Object> params) {
        // One pass: a value quoted from the file is never read as a placeholder.
        Matcher matcher = PARAM.matcher(code.template());
        StringBuilder text = new StringBuilder();
        while (matcher.find()) {
            matcher.appendReplacement(text, Matcher.quoteReplacement(String.valueOf(params.get(matcher.group(1)))));
        }
        matcher.appendTail(text);
        return new ImportMessage(code, Collections.unmodifiableMap(new LinkedHashMap<>(params)), text.toString());
    }
}
