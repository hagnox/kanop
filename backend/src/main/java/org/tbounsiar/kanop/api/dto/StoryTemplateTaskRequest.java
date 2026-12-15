// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.tbounsiar.kanop.api.model.StoryTemplate;

/** repositoryId: a repository linked to the project, where "create branches" puts this task's branch. */
public record StoryTemplateTaskRequest(
        @NotBlank @Size(max = StoryTemplate.MAX_NAME_LENGTH) String name,
        @Size(max = StoryTemplate.MAX_DESCRIPTION_LENGTH) String description,
        @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal estimation,
        @Pattern(regexp = Colors.REQUIRED) String color,
        Long repositoryId) {
}
