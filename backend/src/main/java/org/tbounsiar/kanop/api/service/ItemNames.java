// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.function.Predicate;

/** Names of items built from another one (copies, conversions), at most 100 characters like every item name. */
final class ItemNames {

    static final int MAX = 100;

    private ItemNames() {
    }

    /** Legacy naming of copies: the name itself when free (start 0), else name_1, name_2... */
    static String free(String name, Predicate<String> taken, int start) {
        if (start == 0 && !taken.test(name)) {
            return name;
        }
        for (int index = Math.max(start, 2 - start); ; index++) {
            String suffix = "_" + index;
            String candidate = truncate(name, MAX - suffix.length()) + suffix;
            if (!taken.test(candidate)) {
                return candidate;
            }
        }
    }

    static String truncate(String name, int max) {
        return name == null || name.length() <= max ? name : name.substring(0, max);
    }
}
