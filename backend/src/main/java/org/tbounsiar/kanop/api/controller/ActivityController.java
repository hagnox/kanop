// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ActivityDto;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.service.ActivityService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class ActivityController {

    private final ActivityService activityService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{targets:" + CommentTargetType.PATH_SEGMENTS + "}/{targetId}/activities")
    public List<ActivityDto> list(@PathVariable Long projectId, @PathVariable String targets,
                                  @PathVariable Long targetId) {
        return activityService.list(projectId, CommentTargetType.ofPath(targets), targetId);
    }
}
