// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** The right of a member in a documentation space; each role includes the ones before it. */
public enum DocSpaceRole {
    READER, WRITER, MANAGER;

    public boolean includes(DocSpaceRole other) {
        return compareTo(other) >= 0;
    }
}
