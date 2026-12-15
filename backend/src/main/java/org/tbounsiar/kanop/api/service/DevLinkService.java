// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CiDto;
import org.tbounsiar.kanop.api.dto.DevLinkDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.repository.DevLinkRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.service.CiStatusRecorder.CommitKey;

/** Development links (commits, branches, reviews) with the CI result of their commit, read by the project members. */
@Service
@RequiredArgsConstructor
public class DevLinkService {

    private final DevLinkRepository linkRepository;
    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final CiStatusRecorder ciStatuses;

    /** Links of the story and of its tasks, newest first. */
    @PreAuthorize("@security.visible(#projectId) and @security.isMember(#projectId)")
    @Transactional(readOnly = true)
    public List<DevLinkDto> forStory(Long projectId, Long storyId) {
        if (storyRepository.findByIdAndProjectId(storyId, projectId).isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND);
        }
        return withCi(linkRepository.findForStory(projectId, storyId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.isMember(#projectId)")
    @Transactional(readOnly = true)
    public List<DevLinkDto> forTask(Long projectId, Long taskId) {
        if (taskRepository.findByIdAndProjectId(taskId, projectId).isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TASK_NOT_FOUND);
        }
        return withCi(linkRepository.findForTask(projectId, taskId));
    }

    private List<DevLinkDto> withCi(List<DevLink> links) {
        Map<CommitKey, CiDto> ci = ciStatuses.summaries(links);
        return links.stream().map(link -> {
            CommitKey key = CommitKey.of(link);
            return DevLinkDto.of(link, key == null ? null : ci.get(key));
        }).toList();
    }
}
