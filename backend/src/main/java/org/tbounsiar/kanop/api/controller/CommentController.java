// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.CommentDto;
import org.tbounsiar.kanop.api.dto.CommentRequest;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.service.CommentService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class CommentController {

    private static final String TARGET_COMMENTS = "/{targets:" + CommentTargetType.COMMENT_PATH_SEGMENTS + "}/{targetId}/comments";

    private final CommentService commentService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping(TARGET_COMMENTS)
    public List<CommentDto> list(@PathVariable Long projectId, @PathVariable String targets,
                                 @PathVariable Long targetId) {
        return commentService.list(projectId, targetType(targets), targetId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping(TARGET_COMMENTS)
    @ResponseStatus(HttpStatus.CREATED)
    public CommentDto add(@PathVariable Long projectId, @PathVariable String targets, @PathVariable Long targetId,
                          @Valid @RequestBody CommentRequest request) {
        return commentService.add(projectId, targetType(targets), targetId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/comments/{id}")
    public CommentDto update(@PathVariable Long projectId, @PathVariable Long id,
                             @Valid @RequestBody CommentRequest request) {
        return commentService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/comments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        commentService.delete(projectId, id);
    }

    private static CommentTargetType targetType(String targets) {
        return CommentTargetType.ofPath(targets);
    }
}
