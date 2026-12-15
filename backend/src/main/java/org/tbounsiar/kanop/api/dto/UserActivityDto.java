// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Story;

/** One entry of the header notifications: a story activity in one of the user's projects. */
public record UserActivityDto(Long id, ActivityCode code, String newValue, UserSummaryDto user, Instant createdAt,
                              boolean unread, Long projectId, String projectPkey, String projectName,
                              Long storyId, int storyUid, String storyName) {

    public static UserActivityDto of(Activity activity, Story story, Instant readAt) {
        Project project = activity.getProject();
        return new UserActivityDto(activity.getId(), activity.getCode(), activity.getNewValue(),
                activity.getUser() == null ? null : UserSummaryDto.of(activity.getUser()), activity.getCreatedAt(),
                activity.getCreatedAt().isAfter(readAt), project.getId(), project.getPkey(), project.getName(),
                story.getId(), story.getUid(), story.getName());
    }
}
