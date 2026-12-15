// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.hook;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.CommentRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.StoryAssembler;
import org.tbounsiar.kanop.api.service.TaskAssembler;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

// Hook input: {event, projectId, projectKey, actor, <entity>: DTO, from?, to?}. Built from the
// state of the current transaction, once HookScope has let the runAs user read the project.
@Component
@ConditionalOnScripting
@RequiredArgsConstructor
class HookPayloads {

    // Marks the payload of a job skipped because its runAs user could not read the project: it holds
    // no project data and is never run.
    static final String SKIPPED = "skipped";

    private final JsonMapper jsonMapper;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final CommentRepository commentRepository;
    private final StoryAssembler storyAssembler;
    private final TaskAssembler taskAssembler;

    String projectKey(Long projectId) {
        return projectId == null ? null : projectRepository.findById(projectId).map(Project::getPkey).orElse(null);
    }

    String stateOf(Object item) {
        if (item == null) {
            return null;
        }
        JsonNode state = jsonMapper.valueToTree(item).get("state");
        return state == null || !state.isString() ? null : state.stringValue();
    }

    ObjectNode build(HookEvent event, String projectKey) {
        ObjectNode payload = jsonMapper.createObjectNode();
        payload.put("event", event.name());
        payload.put("projectId", event.projectId());
        payload.put("projectKey", projectKey);
        payload.put("actor", event.actorId() == null ? null
                : userRepository.findById(event.actorId()).map(User::getUsername).orElse(null));
        Object item = event.item() != null ? event.item() : load(event);
        payload.set(event.entity(), jsonMapper.valueToTree(item));
        if (event.from() != null || event.to() != null) {
            payload.put("from", event.from());
            payload.put("to", event.to());
        }
        return payload;
    }

    ObjectNode skipped(HookEvent event, String projectKey) {
        ObjectNode payload = jsonMapper.createObjectNode();
        payload.put("event", event.name());
        payload.put("projectId", event.projectId());
        payload.put("projectKey", projectKey);
        payload.put(SKIPPED, true);
        return payload;
    }

    private Object load(HookEvent event) {
        return switch (event.entity()) {
            case "story" -> storyRepository.findById(event.entityId()).map(storyAssembler::toDto).orElse(null);
            case "task" -> taskRepository.findById(event.entityId()).map(taskAssembler::toDto).orElse(null);
            case "comment" -> commentRepository.findById(event.entityId()).map(comment -> {
                ObjectNode node = jsonMapper.createObjectNode();
                node.put("id", comment.getId());
                node.put("targetType", comment.getTargetType().name());
                node.put("targetId", comment.getTargetId());
                node.put("body", comment.getBody());
                return node;
            }).orElse(null);
            default -> null;
        };
    }
}
