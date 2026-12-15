// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AcceptanceTestDto;
import org.tbounsiar.kanop.api.dto.AcceptanceTestRequest;
import org.tbounsiar.kanop.api.dto.FeatureDto;
import org.tbounsiar.kanop.api.dto.FeatureRequest;
import org.tbounsiar.kanop.api.dto.SplitRequest;
import org.tbounsiar.kanop.api.dto.StoryDto;
import org.tbounsiar.kanop.api.dto.StoryRequest;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.dto.TaskRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.FeatureType;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.TaskType;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ItemAttachmentRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

/**
 * Story menu actions that build other items from a story (legacy copy, split, turn into feature,
 * turn into urgent task). They compose the item services so every rule, rank and event of a
 * normal creation applies.
 */
@Service
@RequiredArgsConstructor
public class StoryConversionService {

    private final StoryService stories;
    private final FeatureService features;
    private final TaskService tasks;
    private final AcceptanceTestService acceptanceTests;
    private final StoryRepository storyRepository;
    private final FeatureRepository featureRepository;
    private final TaskRepository taskRepository;
    private final SprintRepository sprintRepository;
    private final CommentRepository commentRepository;
    private final ItemAttachmentRepository attachmentRepository;
    private final TagCatalog tagCatalog;

    /** Copies a story into the sandbox as "name_1" with its tags and acceptance tests. */
    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public StoryDto copy(Long projectId, Long id) {
        StoryDto source = stories.get(projectId, id);
        String name = ItemNames.free(source.name(), candidate -> storyRepository.existsByProjectIdAndName(projectId, candidate), 1);
        StoryDto copy = stories.create(projectId, new StoryRequest(name, source.description(), source.notes(),
                source.type(), source.featureId(), null, source.businessValue(), source.name(),
                source.affectVersion(), tagCatalog.usable(projectId, source.tags()), null, source.color(),
                source.actorIds()));
        for (AcceptanceTestDto test : acceptanceTests.list(projectId, id)) {
            acceptanceTests.create(projectId, copy.id(),
                    new AcceptanceTestRequest(test.name(), test.description()));
        }
        return stories.get(projectId, copy.id());
    }

    /**
     * Splits a story not yet planned: the story takes the first name, new stories take the others,
     * placed right after it in the same backlog, sharing its effort and value.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public List<StoryDto> split(Long projectId, Long id, SplitRequest request) {
        StoryDto source = stories.get(projectId, id);
        if (source.state().compareTo(StoryState.ESTIMATED) > 0) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
        }
        List<String> names = request.names().stream().map(String::strip).toList();
        int parts = names.size();
        Integer value = source.businessValue() > 0 ? Math.max(1, source.businessValue() / parts) : source.businessValue();
        BigDecimal effort = source.effort() == null ? null
                : source.effort().divide(BigDecimal.valueOf(parts), 0, RoundingMode.DOWN).max(BigDecimal.ONE);

        List<StoryDto> result = new ArrayList<>();
        stories.update(projectId, id, new StoryRequest(names.getFirst(), source.description(), source.notes(),
                source.type(), source.featureId(), source.dependsOnId(), value, source.origin(),
                source.affectVersion(), source.tags(), null, null, null));
        if (effort != null) {
            stories.estimate(projectId, id, effort);
        }
        result.add(stories.get(projectId, id));
        for (String name : names.subList(1, parts)) {
            StoryDto part = stories.create(projectId, new StoryRequest(name, null, null, source.type(),
                    source.featureId(), null, value, source.name(), source.affectVersion(),
                    tagCatalog.usable(projectId, source.tags()), null, source.color(), source.actorIds()));
            if (source.state() != StoryState.SUGGESTED) {
                stories.accept(projectId, part.id());
                if (effort != null) {
                    stories.estimate(projectId, part.id(), effort);
                }
            }
            int after = result.getLast().rank() + 1;
            stories.rank(projectId, part.id(), after);
            result.add(stories.get(projectId, part.id()));
        }
        return result.stream().map(story -> stories.get(projectId, story.id())).toList();
    }

    /** Turns a sandbox story into a feature that keeps its texts, value, tags, comments and attachments. */
    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public FeatureDto turnIntoFeature(Long projectId, Long id) {
        StoryDto source = requireSuggested(projectId, id);
        String name = ItemNames.free(source.name(), candidate -> featureRepository.existsByProjectIdAndName(projectId, candidate), 0);
        FeatureDto feature = features.create(projectId, new FeatureRequest(name, source.description(),
                source.notes(), null, source.businessValue(), FeatureType.FUNCTIONAL, null,
                tagCatalog.usable(projectId, source.tags())));
        moveComments(id, comment -> {
            comment.setStory(null);
            comment.setFeature(featureRepository.getReferenceById(feature.id()));
        });
        attachmentRepository.moveStoryToFeature(id, feature.id());
        stories.delete(projectId, id);
        return features.get(projectId, feature.id());
    }

    /** Turns a sandbox story into an urgent task of the running sprint, keeping its comments and attachments. */
    @PreAuthorize("@security.visible(#projectId) and @security.poWritable(#projectId)")
    @Transactional
    public TaskDto turnIntoTask(Long projectId, Long id) {
        StoryDto source = requireSuggested(projectId, id);
        Long sprintId = sprintRepository.findByProject(projectId).stream()
                .filter(sprint -> sprint.getState() == TimeboxState.IN_PROGRESS)
                .findFirst()
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.CONFLICT, Code.SPRINT_NOT_IN_PROGRESS))
                .getId();
        String color = source.featureId() == null ? null
                : featureRepository.findById(source.featureId()).map(feature -> feature.getColor()).orElse(null);
        TaskDto task = tasks.createForSprint(projectId, sprintId, new TaskRequest(ItemNames.truncate(source.name(), ItemNames.MAX),
                taskDescription(source), source.notes(), null, color, TaskType.URGENT,
                tagCatalog.usable(projectId, source.tags())));
        moveComments(id, comment -> {
            comment.setStory(null);
            comment.setTask(taskRepository.getReferenceById(task.id()));
        });
        attachmentRepository.moveStoryToTask(id, task.id());
        stories.delete(projectId, id);
        return tasks.get(projectId, task.id());
    }

    private StoryDto requireSuggested(Long projectId, Long id) {
        StoryDto source = stories.get(projectId, id);
        if (source.state() != StoryState.SUGGESTED) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_STORY_STATE);
        }
        return source;
    }

    private void moveComments(Long storyId, Consumer<Comment> retarget) {
        List<Comment> comments = commentRepository.findByStory(storyId);
        comments.forEach(retarget);
        commentRepository.saveAllAndFlush(comments);
    }

    // Legacy prefixes the affected version, which a task has no field for.
    private static String taskDescription(StoryDto source) {
        String description = source.description() == null ? "" : source.description();
        return source.affectVersion() == null ? description
                : "Affected version: " + source.affectVersion() + (description.isEmpty() ? "" : "\n" + description);
    }
}
