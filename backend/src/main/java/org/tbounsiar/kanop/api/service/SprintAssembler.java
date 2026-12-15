// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.dto.References;
import org.tbounsiar.kanop.api.dto.SprintDto;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.repository.SprintStoryStats;
import org.tbounsiar.kanop.api.repository.SprintTaskStats;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;

@Component
@RequiredArgsConstructor
public class SprintAssembler {

    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final AttachmentCounts attachmentCounts;

    public List<SprintDto> toDtos(List<Sprint> sprints) {
        if (sprints.isEmpty()) {
            return List.of();
        }
        List<Long> ids = sprints.stream().map(Sprint::getId).toList();
        Map<Long, SprintStoryStats> stories = PlanningSupport.index(storyRepository.findSprintStats(ids),
                SprintStoryStats::sprintId);
        Map<Long, SprintTaskStats> tasks = PlanningSupport.index(taskRepository.findSprintStats(ids),
                SprintTaskStats::sprintId);
        Map<Long, Long> attachments = attachmentCounts.of(AttachmentTargetType.SPRINT, ids);
        return sprints.stream().map(sprint -> {
            SprintStoryStats story = stories.get(sprint.getId());
            SprintTaskStats task = tasks.get(sprint.getId());
            return new SprintDto(sprint.getId(), sprint.getRelease().getId(), sprint.getOrderNumber(),
                    sprint.getNumber(), sprint.getNumber(), References.sprint(sprint.getNumber()), sprint.getGoal(),
                    sprint.getStartDate(), sprint.getEndDate(), sprint.getState(), sprint.getVelocity(), sprint.getCapacity(),
                    story == null || story.plannedEffort() == null ? BigDecimal.ZERO : story.plannedEffort(),
                    sprint.getInitialRemainingTime(),
                    task == null || task.remainingTime() == null ? BigDecimal.ZERO : task.remainingTime(),
                    sprint.getDeliveredVersion(), sprint.getRetrospective(), sprint.getDoneDefinition(),
                    story == null ? 0 : story.count(), story == null ? 0 : story.doneCount(),
                    sprint.getInProgressAt(), sprint.getDoneAt(),
                    attachments.getOrDefault(sprint.getId(), 0L));
        }).toList();
    }
}
