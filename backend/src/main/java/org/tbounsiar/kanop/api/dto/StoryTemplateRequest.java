// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.StoryTemplate;
import org.tbounsiar.kanop.api.model.StoryType;

/**
 * The tasks are the complete ordered list (null means none); an update replaces the previous list.
 * color: default colour of the stories created from the template; null keeps the current one, an empty string clears it.
 */
public record StoryTemplateRequest(
        @NotBlank @Size(max = StoryTemplate.MAX_NAME_LENGTH) String name,
        @Size(max = StoryTemplate.MAX_DESCRIPTION_LENGTH) String description,
        StoryType storyType,
        @Size(max = StoryTemplate.MAX_TASKS) List<@Valid StoryTemplateTaskRequest> tasks,
        @Pattern(regexp = Colors.OPTIONAL) String color) {
}
