// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.CommentTargetType;

public record CommentDto(
        Long id,
        CommentTargetType targetType,
        Long targetId,
        String body,
        UserSummaryDto author,
        Instant createdAt,
        Instant editedAt,
        boolean canEdit,
        boolean canDelete) {
}
