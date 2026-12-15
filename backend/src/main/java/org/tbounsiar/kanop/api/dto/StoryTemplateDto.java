// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import org.tbounsiar.kanop.api.model.StoryTemplate;
import org.tbounsiar.kanop.api.model.StoryType;

public record StoryTemplateDto(Long id, String name, String description, StoryType storyType, int position,
                               List<StoryTemplateTaskDto> tasks, String color) {

    public static StoryTemplateDto of(StoryTemplate template) {
        return new StoryTemplateDto(template.getId(), template.getName(), template.getDescription(),
                template.getStoryType(), template.getPosition(),
                template.getTasks().stream().map(StoryTemplateTaskDto::of).toList(), template.getColor());
    }
}
