// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

/** What a personal access token may do with its owner's rights: only read, or read and write. */
public enum TokenLevel {
    READ,
    WRITE
}
