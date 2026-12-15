// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.math.BigDecimal;
import org.tbounsiar.kanop.api.model.StoryTemplateTask;

public record StoryTemplateTaskDto(Long id, int position, String name, String description, BigDecimal estimation,
                                   String color, Long repositoryId) {

    public static StoryTemplateTaskDto of(StoryTemplateTask task) {
        return new StoryTemplateTaskDto(task.getId(), task.getPosition(), task.getName(), task.getDescription(),
                task.getEstimation(), task.getColor(), task.getRepository() == null ? null : task.getRepository().getId());
    }
}
