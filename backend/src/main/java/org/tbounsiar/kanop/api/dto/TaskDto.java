// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;

public record TaskDto(Long id, int uid, String ref, Long sprintId, Long storyId, TaskType type, TaskState state, int rank,
                      String name, String description, String notes, BigDecimal estimation,
                      BigDecimal initialEstimation, BigDecimal spent, boolean blocked, String color,
                      UserSummaryDto responsible, UserSummaryDto creator, Instant inProgressAt, Instant doneAt,
                      List<String> tags, Long columnId, Long repositoryId,
                      long attachmentCount) {

    public static TaskDto of(Task task, long attachmentCount) {
        return new TaskDto(task.getId(), task.getUid(), References.task(task.getProject().getPkey(), task.getUid()),
                task.getSprint() == null ? null : task.getSprint().getId(),
                task.getStory() == null ? null : task.getStory().getId(),
                task.getType(), task.getState(), task.getRank(), task.getName(), task.getDescription(),
                task.getNotes(), task.getEstimation(), task.getInitialEstimation(), task.getSpent(),
                task.isBlocked(), task.getColor(),
                task.getResponsible() == null ? null : UserSummaryDto.of(task.getResponsible()),
                UserSummaryDto.of(task.getCreator()), task.getInProgressAt(), task.getDoneAt(),
                Tags.names(task.getTags()),
                task.getBoardColumn() == null ? null : task.getBoardColumn().getId(),
                task.getRepository() == null ? null : task.getRepository().getId(),
                attachmentCount);
    }
}
