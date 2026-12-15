// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.ItemAttachmentRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

/** Task menu actions that build another item from a task, composing the item services like StoryConversionService. */
@Service
@RequiredArgsConstructor
public class TaskConversionService {

    private final TaskService tasks;
    private final StoryService stories;
    private final StoryRepository storyRepository;
    private final CommentRepository commentRepository;
    private final ItemAttachmentRepository attachmentRepository;
    private final TagCatalog tagCatalog;

    /**
     * Legacy makeStory: a sandbox story with the task's name (suffixed when taken), texts and tags takes over
     * its comments and files, then the task is deleted. Only who may delete the task and create a story;
     * a done task, or one of a closed sprint, stays.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.canDeleteTask(#projectId, #id)")
    @Transactional
    public StoryDto turnIntoStory(Long projectId, Long id) {
        TaskDto source = tasks.get(projectId, id);
        if (source.state() == TaskState.DONE) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_TASK_STATE);
        }
        // Before the story exists: its creation publishes events (activity, hooks) a later refusal cannot take back.
        tasks.requireDeletable(projectId, id);
        String name = ItemNames.free(source.name(),
                candidate -> storyRepository.existsByProjectIdAndName(projectId, candidate), 0);
        StoryDto story = stories.create(projectId, new StoryRequest(name, source.description(), source.notes(),
                StoryType.USER_STORY, null, null, null, null, null, tagCatalog.usable(projectId, source.tags()),
                null, null, null));
        List<Comment> comments = commentRepository.findByTask(id);
        comments.forEach(comment -> {
            comment.setTask(null);
            comment.setStory(storyRepository.getReferenceById(story.id()));
        });
        commentRepository.saveAllAndFlush(comments);
        attachmentRepository.moveTaskToStory(id, story.id());
        // Deleting last: should its rules still refuse, the whole conversion rolls back.
        tasks.delete(projectId, id);
        return stories.get(projectId, story.id());
    }
}
