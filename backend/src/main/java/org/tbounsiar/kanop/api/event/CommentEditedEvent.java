// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import org.tbounsiar.kanop.api.model.CommentTargetType;

public record CommentEditedEvent(Long commentId, CommentTargetType targetType, Long targetId, Long projectId,
                               Long actorId) {
}
