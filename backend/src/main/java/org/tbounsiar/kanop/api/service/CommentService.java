// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CommentDto;
import org.tbounsiar.kanop.api.dto.CommentRequest;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.event.CommentAddedEvent;
import org.tbounsiar.kanop.api.event.CommentEditedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.config.security.CommentRights;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

@Service
@RequiredArgsConstructor
public class CommentService {

    private final CommentRepository commentRepository;
    private final WorkItems items;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final DocPages docPages;
    private final ProjectSecurity security;
    private final ApplicationEventPublisher events;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<CommentDto> list(Long projectId, CommentTargetType targetType, Long targetId) {
        List<Comment> comments = switch (targetType) {
            case STORY -> commentRepository.findByStory(items.story(projectId, targetId).getId());
            case TASK -> commentRepository.findByTask(items.task(projectId, targetId).getId());
            case FEATURE -> commentRepository.findByFeature(items.feature(projectId, targetId).getId());
            case DOC_PAGE -> commentRepository.findByDocPage(docPages.find(projectId, targetId).getId());
        };
        CommentRights rights = security.commentRights(projectId);
        return comments.stream().map(comment -> toDto(comment, rights)).toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.memberWritable(#projectId)")
    @Transactional
    public CommentDto add(Long projectId, CommentTargetType targetType, Long targetId, CommentRequest request) {
        Comment comment = newComment(projectId, targetType, targetId);
        comment.setAuthor(userRepository.getReferenceById(CurrentUser.id()));
        comment.setBody(request.body().trim());
        commentRepository.save(comment);
        events.publishEvent(new CommentAddedEvent(comment.getId(), targetType, targetId, projectId, CurrentUser.id()));
        return toDto(comment, security.commentRights(projectId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.canEditComment(#projectId, #id)")
    @Transactional
    public CommentDto update(Long projectId, Long id, CommentRequest request) {
        Comment comment = find(projectId, id);
        CommentRights rights = security.commentRights(projectId);
        if (!rights.canEdit(comment)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        String body = request.body().trim();
        if (!body.equals(comment.getBody())) {
            comment.setBody(body);
            comment.setEditedAt(Instant.now());
            events.publishEvent(new CommentEditedEvent(comment.getId(), comment.getTargetType(),
                    comment.getTargetId(), projectId, CurrentUser.id()));
        }
        return toDto(comment, rights);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.canDeleteComment(#projectId, #id)")
    @Transactional
    public void delete(Long projectId, Long id) {
        Comment comment = find(projectId, id);
        if (!security.mayDeleteComment(projectId, comment)) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
        }
        commentRepository.delete(comment);
    }

    private Comment newComment(Long projectId, CommentTargetType targetType, Long targetId) {
        Comment comment = new Comment();
        switch (targetType) {
            case STORY -> comment.setStory(items.story(projectId, targetId));
            case TASK -> comment.setTask(items.task(projectId, targetId));
            case FEATURE -> comment.setFeature(items.feature(projectId, targetId));
            case DOC_PAGE -> comment.setDocPage(docPages.find(projectId, targetId));
        }
        comment.setProject(projectRepository.getReferenceById(projectId));
        return comment;
    }

    private Comment find(Long projectId, Long id) {
        return commentRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.COMMENT_NOT_FOUND));
    }

    private static CommentDto toDto(Comment comment, CommentRights rights) {
        return new CommentDto(comment.getId(), comment.getTargetType(), comment.getTargetId(), comment.getBody(),
                UserSummaryDto.of(comment.getAuthor()), comment.getCreatedAt(), comment.getEditedAt(),
                rights.canEdit(comment), rights.canDelete(comment));
    }
}
