// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.TaskDto;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.Task;

@Component
@RequiredArgsConstructor
public class TaskAssembler {

    private final AttachmentCounts attachmentCounts;

    public TaskDto toDto(Task task) {
        return toDtos(List.of(task)).getFirst();
    }

    public List<TaskDto> toDtos(List<Task> tasks) {
        Map<Long, Long> counts = attachmentCounts.of(AttachmentTargetType.TASK,
                tasks.stream().map(Task::getId).toList());
        return tasks.stream().map(task -> TaskDto.of(task, counts.getOrDefault(task.getId(), 0L))).toList();
    }
}
