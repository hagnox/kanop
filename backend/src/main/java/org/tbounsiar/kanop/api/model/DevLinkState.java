// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** BRANCH links are ACTIVE or DELETED, REVIEW links OPEN, MERGED or CLOSED; COMMIT and ISSUE links have no state. */
public enum DevLinkState {
    ACTIVE, DELETED, OPEN, MERGED, CLOSED
}
