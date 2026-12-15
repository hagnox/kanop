// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.UnreadActivitiesDto;
import org.tbounsiar.kanop.api.dto.UserActivityDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ActivityRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * Header notifications (legacy {@code UserController.activities}): story creations and state changes made by
 * others in the projects the user owns or is a member of, with an unread mark against the user's last read.
 */
@Service
@RequiredArgsConstructor
public class ActivityFeedService {

    /** Legacy {@code icescrum.activities.important}: story save and updateState. */
    static final Set<ActivityCode> CODES = Set.of(ActivityCode.CREATED, ActivityCode.STATE);
    static final int LIMIT = 15;

    private final ActivityRepository activityRepository;
    private final UserRepository userRepository;

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<UserActivityDto> recent() {
        User user = currentUser();
        TokenLimits limits = TokenLimits.current();
        return activityRepository.findFeed(user.getId(), CODES, !limits.projectLimited(), projectIds(limits),
                        PageRequest.of(0, LIMIT)).stream()
                .map(row -> UserActivityDto.of((Activity) row[0], (Story) row[1], user.getActivitiesReadAt()))
                .toList();
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public UnreadActivitiesDto unreadCount() {
        User user = currentUser();
        TokenLimits limits = TokenLimits.current();
        return new UnreadActivitiesDto(activityRepository.countFeedSince(user.getId(), CODES,
                !limits.projectLimited(), projectIds(limits), user.getActivitiesReadAt()));
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void markRead() {
        currentUser().setActivitiesReadAt(Instant.now());
    }

    // An empty IN list is not portable SQL: no real project has the id 0.
    private static Collection<Long> projectIds(TokenLimits limits) {
        return limits.projectLimited() && !limits.projectIds().isEmpty() ? limits.projectIds() : List.of(0L);
    }

    private User currentUser() {
        return userRepository.findById(CurrentUser.id())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND));
    }
}
