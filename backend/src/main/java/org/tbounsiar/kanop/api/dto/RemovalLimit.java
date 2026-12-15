// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

// A mapping run is refused when it would remove more than percent % of the rows it manages and more
// than count rows: an IdM answering empty or truncated must not wipe the memberships.
public record RemovalLimit(int percent, int count) {

    public static final RemovalLimit DEFAULT = new RemovalLimit(20, 5);

    public boolean exceeded(int removed, int managed) {
        return removed > count && (long) removed * 100 > (long) percent * managed;
    }
}
