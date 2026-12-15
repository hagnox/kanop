// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CommentDto;
import org.tbounsiar.kanop.api.dto.CommentRequest;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.CommentRights;
import org.tbounsiar.kanop.config.security.DocSpaceSecurity;

/**
 * Comments on the pages of a documentation space. Every member comments (readers too, like the stakeholders of a
 * project); the author edits their own; managers and administrators delete any. Space comments are not project
 * events: no activity, notification, follower or script hook is about them, only the live events of the space.
 */
@Service
@RequiredArgsConstructor
public class DocSpaceCommentService {

    private final CommentRepository commentRepository;
    private final DocSpaceRepository spaceRepository;
    private final UserRepository userRepository;
    private final DocPages pages;
    private final DocSpaceSecurity security;

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId)")
    @Transactional(readOnly = true)
    public List<CommentDto> list(Long spaceId, Long pageId) {
        CommentRights rights = rights(spaceId);
        return commentRepository.findByDocPage(pages.find(DocContainer.space(spaceId), pageId).getId()).stream()
                .map(comment -> toDto(comment, rights)).toList();
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId)")
    @Transactional
    public CommentDto add(Long spaceId, Long pageId, CommentRequest request) {
        Comment comment = new Comment();
        comment.setDocPage(pages.find(DocContainer.space(spaceId), pageId));
        comment.setSpace(spaceRepository.getReferenceById(spaceId));
        comment.setAuthor(userRepository.getReferenceById(CurrentUser.id()));
        comment.setBody(request.body().trim());
        commentRepository.save(comment);
        return toDto(comment, rights(spaceId));
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId)")
    @Transactional
    public CommentDto update(Long spaceId, Long id, CommentRequest request) {
        Comment comment = find(spaceId, id);
        CommentRights rights = rights(spaceId);
        if (!rights.canEdit(comment)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        String body = request.body().trim();
        if (!body.equals(comment.getBody())) {
            comment.setBody(body);
            comment.setEditedAt(Instant.now());
        }
        return toDto(comment, rights);
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId)")
    @Transactional
    public void delete(Long spaceId, Long id) {
        Comment comment = find(spaceId, id);
        if (!rights(spaceId).canDelete(comment)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        commentRepository.delete(comment);
    }

    // Reaching here means the caller reads the space: every member may write a comment.
    private CommentRights rights(Long spaceId) {
        return new CommentRights(CurrentUser.id(), true, security.manageable(spaceId));
    }

    private Comment find(Long spaceId, Long id) {
        return commentRepository.findByIdAndSpaceId(id, spaceId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.COMMENT_NOT_FOUND));
    }

    private static CommentDto toDto(Comment comment, CommentRights rights) {
        return new CommentDto(comment.getId(), comment.getTargetType(), comment.getTargetId(), comment.getBody(),
                UserSummaryDto.of(comment.getAuthor()), comment.getCreatedAt(), comment.getEditedAt(),
                rights.canEdit(comment), rights.canDelete(comment));
    }
}
