// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Tag name rules shared by stories, tasks, features and the tag catalogue (legacy: case kept, duplicates ignored). */
public final class Tags {

    public static final int MAX_LENGTH = 50;
    public static final int MAX_COUNT = 20;

    private Tags() {
    }

    /** Trims, drops blanks and keeps the first spelling of names equal ignoring case. */
    public static Set<String> normalize(Collection<String> names) {
        Map<String, String> byKey = new LinkedHashMap<>();
        for (String name : names) {
            if (name == null || name.isBlank()) {
                continue;
            }
            String trimmed = name.strip();
            byKey.putIfAbsent(trimmed.toLowerCase(Locale.ROOT), trimmed);
        }
        return new LinkedHashSet<>(byKey.values());
    }

    /** Names in case-insensitive alphabetical order, as legacy lists them. */
    public static List<String> sorted(Collection<String> names) {
        List<String> list = new ArrayList<>(names);
        list.sort(String.CASE_INSENSITIVE_ORDER);
        return list;
    }

    /** Names of catalogue tags, sorted like {@link #sorted}. */
    public static List<String> names(Collection<Tag> tags) {
        return sorted(tags.stream().map(Tag::getName).toList());
    }

    public static boolean contains(Collection<Tag> tags, String name) {
        return tags.stream().anyMatch(tag -> tag.getName().equalsIgnoreCase(name));
    }
}
