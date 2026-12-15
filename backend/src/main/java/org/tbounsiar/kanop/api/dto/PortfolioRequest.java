// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.PortfolioFramework;
import org.tbounsiar.kanop.api.model.Project;

/** framework null means DEFAULT on create and unchanged on update; projectIds null keeps the projects on update. */
public record PortfolioRequest(
        @NotBlank @Size(max = Project.MAX_KEY_LENGTH) @Pattern(regexp = Project.KEY_PATTERN) String fkey,
        @NotBlank @Size(max = Portfolio.MAX_NAME_LENGTH) String name,
        @Size(max = Portfolio.MAX_DESCRIPTION_LENGTH) String description,
        PortfolioFramework framework,
        List<@NotNull Long> projectIds) {
}
