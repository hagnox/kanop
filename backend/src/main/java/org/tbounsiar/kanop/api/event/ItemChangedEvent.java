// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import org.tbounsiar.kanop.api.model.CommentTargetType;

// item is the DTO the service returned (the last known one for a deletion).
public record ItemChangedEvent(CommentTargetType type, ItemChange change, Long projectId, Long itemId, Object item,
                               Long actorId) {
}
