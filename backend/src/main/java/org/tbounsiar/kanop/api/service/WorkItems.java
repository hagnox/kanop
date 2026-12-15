// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.repository.FeatureRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.SprintRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

/** Finds a work item of a project by id, or answers the 404 of its type (an item of another project is not found). */
@Component
@RequiredArgsConstructor
public class WorkItems {

    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final FeatureRepository featureRepository;
    private final ReleaseRepository releaseRepository;
    private final SprintRepository sprintRepository;

    public Story story(Long projectId, Long id) {
        return storyRepository.findByIdAndProjectId(id, projectId).orElseThrow(() -> notFound(Code.STORY_NOT_FOUND));
    }

    public Task task(Long projectId, Long id) {
        return taskRepository.findByIdAndProjectId(id, projectId).orElseThrow(() -> notFound(Code.TASK_NOT_FOUND));
    }

    public Feature feature(Long projectId, Long id) {
        return featureRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> notFound(Code.FEATURE_NOT_FOUND));
    }

    public Release release(Long projectId, Long id) {
        return releaseRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> notFound(Code.RELEASE_NOT_FOUND));
    }

    public Sprint sprint(Long projectId, Long id) {
        return sprintRepository.findByIdAndReleaseProjectId(id, projectId)
                .orElseThrow(() -> notFound(Code.SPRINT_NOT_FOUND));
    }

    private static ApiRuntimeException notFound(Code code) {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, code);
    }
}
