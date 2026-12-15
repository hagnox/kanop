// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import org.tbounsiar.kanop.api.model.PlanningPokerType;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectType;

public record CreateProjectRequest(
        @NotBlank @Size(max = Project.MAX_KEY_LENGTH) @Pattern(regexp = Project.KEY_PATTERN) String pkey,
        @NotBlank @Size(max = 200) String name,
        @Size(max = 5000) String description,
        @NotNull LocalDate startDate,
        @NotNull Boolean privateProject,
        PlanningPokerType planningPoker,
        ProjectType type,
        // Existing team owned by the caller; absent = a new team named after the project.
        Long teamId) {
}
