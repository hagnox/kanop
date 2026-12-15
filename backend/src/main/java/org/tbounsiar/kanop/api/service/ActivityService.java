// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ActivityDto;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.repository.ActivityRepository;

@Service
@RequiredArgsConstructor
public class ActivityService {

    private final ActivityRepository activityRepository;

    /** History of a story, task or feature, newest first, without the entries that only hold a baseline. */
    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<ActivityDto> list(Long projectId, CommentTargetType targetType, Long targetId) {
        return activityRepository
                .findByProjectIdAndTargetTypeAndTargetIdOrderByIdDesc(projectId, targetType, targetId).stream()
                .filter(activity -> !(activity.getCode() == ActivityCode.UPDATED
                        && activity.getField() == null))
                .map(ActivityDto::of)
                .toList();
    }
}
