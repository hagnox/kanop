// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.StoryFollowersDto;
import org.tbounsiar.kanop.api.service.StoryFollowerService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/stories/{storyId}")
@RequiredArgsConstructor
public class StoryFollowerController {

    private final StoryFollowerService followerService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/followers")
    public StoryFollowersDto list(@PathVariable Long projectId, @PathVariable Long storyId) {
        return followerService.list(projectId, storyId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/follow")
    public StoryFollowersDto follow(@PathVariable Long projectId, @PathVariable Long storyId) {
        return followerService.follow(projectId, storyId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/follow")
    public StoryFollowersDto unfollow(@PathVariable Long projectId, @PathVariable Long storyId) {
        return followerService.unfollow(projectId, storyId);
    }
}
