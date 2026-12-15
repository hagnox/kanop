// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.event.ChangeSource;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.CommentTargetType;

/**
 * cause is set when a state change came from a sprint, a release or a forge event rather than a user's move;
 * source is ASSISTANT when the user confirmed the change in the assistant.
 */
public record ActivityDto(Long id, ActivityCode code, String field, String oldValue, String newValue,
                          UserSummaryDto user, Instant createdAt, CommentTargetType targetType, Long targetId,
                          StateChangeCause cause, ChangeSource source) {

    public static ActivityDto of(Activity activity) {
        return new ActivityDto(activity.getId(), activity.getCode(), activity.getField(), activity.getOldValue(),
                activity.getNewValue(), activity.getUser() == null ? null : UserSummaryDto.of(activity.getUser()),
                activity.getCreatedAt(), activity.getTargetType(), activity.getTargetId(),
                activity.getCause() == null ? null : new StateChangeCause(activity.getCause(), activity.getCauseLabel()),
                activity.getSource());
    }
}
