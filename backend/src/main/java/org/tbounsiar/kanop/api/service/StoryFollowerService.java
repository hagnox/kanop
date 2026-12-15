// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.StoryFollowersDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.event.CommentAddedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.repository.StoryFollowerRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.auth.CurrentUser;

@Service
@RequiredArgsConstructor
public class StoryFollowerService {

    private final StoryFollowerRepository followerRepository;
    private final StoryRepository storyRepository;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public StoryFollowersDto list(Long projectId, Long storyId) {
        return toDto(find(projectId, storyId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public StoryFollowersDto follow(Long projectId, Long storyId) {
        Story story = find(projectId, storyId);
        autoFollow(story.getId(), CurrentUser.id());
        return toDto(story);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public StoryFollowersDto unfollow(Long projectId, Long storyId) {
        Story story = find(projectId, storyId);
        followerRepository.deleteByStoryIdAndUserId(story.getId(), CurrentUser.id());
        return toDto(story);
    }

    @EventListener
    public void followCommentedStory(CommentAddedEvent event) {
        if (event.targetType() == CommentTargetType.STORY) {
            autoFollow(event.targetId(), event.actorId());
        }
    }

    void autoFollow(Long storyId, Long userId) {
        followerRepository.insertIfAbsent(storyId, userId, Instant.now());
    }

    private StoryFollowersDto toDto(Story story) {
        Long me = CurrentUser.id();
        List<UserSummaryDto> followers = followerRepository.findWithUserByStoryId(story.getId()).stream()
                .map(follower -> UserSummaryDto.of(follower.getUser()))
                .toList();
        boolean following = followers.stream().anyMatch(follower -> follower.id().equals(me));
        return new StoryFollowersDto(followers.size(), following, followers);
    }

    private Story find(Long projectId, Long id) {
        return storyRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
    }
}
