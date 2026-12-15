// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * A card without its author: {@code mine} only tells the reader whether they wrote it. {@code edited} is a flag, not
 * a time: an exact edit time would help to tell who was typing.
 */
public record RetrospectiveCardDto(Long id, String column, String text, int votes, boolean voted, boolean mine,
                                   boolean canEdit, boolean canDelete, boolean edited,
                                   RetrospectiveActionDto action) {
}
