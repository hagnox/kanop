// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.KanbanMoveRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.service.KanbanService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/kanban/stories")
@RequiredArgsConstructor
public class KanbanController {

    private final KanbanService kanbanService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<StoryDto> list(@PathVariable Long projectId) {
        return kanbanService.stories(projectId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{storyId}")
    public StoryDto move(@PathVariable Long projectId, @PathVariable Long storyId,
                         @Valid @RequestBody KanbanMoveRequest request) {
        return kanbanService.move(projectId, storyId, request);
    }
}
