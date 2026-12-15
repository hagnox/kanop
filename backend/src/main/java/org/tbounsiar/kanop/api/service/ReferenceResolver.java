// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Locale;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.BaseEntity;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.TimeboxState;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

/**
 * Turns the readable references a client may send in place of ids into ids: project {@code KAN}, release
 * {@code R2}, sprint {@code S7}, {@code current}, {@code next} or {@code last}, story {@code KAN-12}, task
 * {@code KAN-T34}. A bare number is an id and is returned as is, unchecked: the service that receives it applies its
 * own rights. A reference is resolved only inside a project the caller can read, and an unknown one gives the item's
 * not-found code with the reference in the message, the same whether the item is missing or out of reach.
 */
@Service
@RequiredArgsConstructor
public class ReferenceResolver {

    /**
     * What a reference names, with the parameter name and the path segment that carry it. Declared in resolution
     * order: releases and sprints are numbered inside the project, so the project comes first.
     */
    public enum Kind {
        PROJECT("projectId", "projects"),
        RELEASE("releaseId", "releases"),
        SPRINT("sprintId", "sprints"),
        STORY("storyId", "stories"),
        TASK("taskId", "tasks");

        private final String parameter;
        private final String segment;

        Kind(String parameter, String segment) {
            this.parameter = parameter;
            this.segment = segment;
        }

        public String parameter() {
            return parameter;
        }

        public static Optional<Kind> ofParameter(String name) {
            return Arrays.stream(values()).filter(kind -> kind.parameter.equals(name)).findFirst();
        }

        public static Optional<Kind> ofSegment(String segment) {
            return Arrays.stream(values()).filter(kind -> kind.segment.equals(segment)).findFirst();
        }
    }

    private static final Pattern ID = Pattern.compile("[0-9]{1,18}");
    private static final Pattern NUMBERED = Pattern.compile("([RS])([0-9]{1,9})", Pattern.CASE_INSENSITIVE);

    private final ProjectRepository projectRepository;
    private final ReleaseRepository releaseRepository;
    private final SprintRepository sprintRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final ProjectSecurity security;

    /** True when the text is a technical id rather than a reference. */
    public static boolean isId(String text) {
        return text != null && ID.matcher(text.strip()).matches();
    }

    /**
     * The id a value names. {@code projectId} is the project of the request, needed for releases and sprints only
     * (stories and tasks carry their project key).
     */
    @Transactional(readOnly = true)
    public Long resolve(Kind kind, String value, Long projectId) {
        String text = value == null ? "" : value.strip();
        if (isId(text)) {
            return Long.valueOf(text);
        }
        return switch (kind) {
            case PROJECT -> project(text);
            case RELEASE -> release(requireProject(projectId, text), text);
            case SPRINT -> sprint(requireProject(projectId, text), text);
            case STORY -> item(projectId, text, DocReferenceType.STORY, Code.STORY_NOT_FOUND, "story");
            case TASK -> item(projectId, text, DocReferenceType.TASK, Code.TASK_NOT_FOUND, "task");
        };
    }

    private Long project(String key) {
        return projectRepository.findByPkey(key.toUpperCase(Locale.ROOT)).map(BaseEntity::getId)
                .filter(security::canRead)
                .orElseThrow(() -> notFound(Code.PROJECT_NOT_FOUND, "project", key));
    }

    private Long release(Long projectId, String text) {
        Matcher matcher = NUMBERED.matcher(text);
        if (!matcher.matches() || !matcher.group(1).equalsIgnoreCase("R")) {
            throw notFound(Code.RELEASE_NOT_FOUND, "release", text);
        }
        return releaseRepository.findByProjectIdAndOrderNumber(projectId, Integer.parseInt(matcher.group(2)))
                .map(BaseEntity::getId)
                .orElseThrow(() -> notFound(Code.RELEASE_NOT_FOUND, "release", text));
    }

    private Long sprint(Long projectId, String text) {
        Matcher matcher = NUMBERED.matcher(text);
        if (matcher.matches() && matcher.group(1).equalsIgnoreCase("S")) {
            return sprintRepository.findByProjectIdAndNumber(projectId, Integer.parseInt(matcher.group(2)))
                    .map(BaseEntity::getId)
                    .orElseThrow(() -> notFound(Code.SPRINT_NOT_FOUND, "sprint", text));
        }
        List<Sprint> sprints = sprintRepository.findByProject(projectId);
        Sprint found = switch (text.toLowerCase(Locale.ROOT)) {
            case "current" -> first(sprints, sprint -> sprint.getState() == TimeboxState.IN_PROGRESS);
            case "next" -> first(sprints, sprint -> sprint.getState() == TimeboxState.WAIT);
            case "last" -> first(sprints.reversed(), sprint -> sprint.getState() == TimeboxState.DONE);
            default -> null;
        };
        if (found == null) {
            throw notFound(Code.SPRINT_NOT_FOUND, "sprint", text);
        }
        return found.getId();
    }

    // The project of the request, when there is one, is checked first: a reference then fails as an id would.
    private Long readable(Long projectId) {
        if (projectId != null && !security.canRead(projectId)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND);
        }
        return projectId;
    }

    private Long item(Long requestProjectId, String text, DocReferenceType type, Code code, String label) {
        readable(requestProjectId);
        DocReferenceExtractor.Reference reference = DocReferenceExtractor.parse(text.toUpperCase(Locale.ROOT))
                .filter(parsed -> parsed.type() == type)
                .orElseThrow(() -> notFound(code, label, text));
        Long projectId = projectRepository.findByPkey(reference.projectKey()).map(BaseEntity::getId)
                .filter(security::canRead)
                .orElseThrow(() -> notFound(code, label, text));
        return (type == DocReferenceType.STORY
                ? storyRepository.findByProjectIdAndUid(projectId, reference.uid()).map(BaseEntity::getId)
                : taskRepository.findByProjectIdAndUid(projectId, reference.uid()).map(BaseEntity::getId))
                .orElseThrow(() -> notFound(code, label, text));
    }

    private Long requireProject(Long projectId, String text) {
        if (projectId == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The reference " + text + " needs a project: give the id instead");
        }
        return readable(projectId);
    }

    private static Sprint first(List<Sprint> sprints, Predicate<Sprint> wanted) {
        return sprints.stream().filter(wanted).findFirst().orElse(null);
    }

    private static ApiRuntimeException notFound(Code code, String label, String reference) {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, code, "No " + label + " " + reference);
    }
}
