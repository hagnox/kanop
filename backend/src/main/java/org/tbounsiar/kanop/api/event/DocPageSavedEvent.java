// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

/**
 * A page created or whose title or body changed, published inside the saving transaction with the saved
 * content. Not published for a move or when a save changes nothing.
 */
public record DocPageSavedEvent(Long pageId, int version, String title, String body) {
}
