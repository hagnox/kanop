// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.Project;

/** Same key rule as a project key: the two share one namespace. */
public record CreateDocSpaceRequest(
        @NotBlank @Size(max = Project.MAX_KEY_LENGTH) @Pattern(regexp = Project.KEY_PATTERN) String key,
        @NotBlank @Size(max = DocSpace.MAX_NAME_LENGTH) String name) {
}
