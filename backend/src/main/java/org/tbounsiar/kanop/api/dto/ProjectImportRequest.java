// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.Project;

/**
 * The answers to an import preview. {@code teamId}: an existing team owned by the caller; absent, a new team is
 * created. {@code users}: the Kanop user each person of the file becomes; a person left out, or given no
 * {@code userId}, is nobody.
 */
public record ProjectImportRequest(
        @NotBlank @Size(max = Project.MAX_KEY_LENGTH) @Pattern(regexp = Project.KEY_PATTERN) String pkey,
        @NotBlank @Size(max = 200) String name,
        Long teamId,
        @Size(max = ProjectExportDocument.MAX_USERS) List<@NotNull @Valid UserMapping> users) {

    public record UserMapping(@NotNull Long fileUserId, Long userId) {
    }
}
