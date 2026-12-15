// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** Optional colour fields where null keeps the current value and an empty string clears it. */
public final class Colors {

    public static final String REQUIRED = "^#[0-9a-fA-F]{6}$";
    public static final String OPTIONAL = "^(#[0-9a-fA-F]{6})?$";

    private Colors() {
    }

    public static String next(String current, String requested) {
        if (requested == null) {
            return current;
        }
        return requested.isEmpty() ? null : requested;
    }
}
