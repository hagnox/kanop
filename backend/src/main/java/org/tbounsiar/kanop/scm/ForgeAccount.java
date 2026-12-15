// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

/** An account of a forge: its stable id (logins can be renamed and taken again) and its current login. */
public record ForgeAccount(String id, String login) {
}
