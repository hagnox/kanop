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
import org.tbounsiar.kanop.api.service.DocSpaceCommentService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/** Comments on the pages of a documentation space, with the paths of the project comments under the space. */
@RestController
@RequestMapping("/api/v1/doc-spaces/{spaceId}")
@RequiredArgsConstructor
public class DocSpaceCommentController {

    private final DocSpaceCommentService commentService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/doc-pages/{pageId}/comments")
    public List<CommentDto> list(@PathVariable Long spaceId, @PathVariable Long pageId) {
        return commentService.list(spaceId, pageId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/doc-pages/{pageId}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public CommentDto add(@PathVariable Long spaceId, @PathVariable Long pageId,
                          @Valid @RequestBody CommentRequest request) {
        return commentService.add(spaceId, pageId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/comments/{id}")
    public CommentDto update(@PathVariable Long spaceId, @PathVariable Long id,
                             @Valid @RequestBody CommentRequest request) {
        return commentService.update(spaceId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/comments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long spaceId, @PathVariable Long id) {
        commentService.delete(spaceId, id);
    }
}
