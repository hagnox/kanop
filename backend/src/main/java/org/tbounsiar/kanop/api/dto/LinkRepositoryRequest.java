// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.model.ScmRepository;

/** fullPath: GitHub, Gitea and Forgejo "owner/name", GitLab "group/subgroup/name". */
public record LinkRepositoryRequest(
        @NotNull Long connectionId,
        @NotBlank @Size(max = ScmRepository.MAX_PATH_LENGTH)
        @Pattern(regexp = "^[A-Za-z0-9_][A-Za-z0-9_.-]*(/[A-Za-z0-9_][A-Za-z0-9_.-]*){1,20}$",
                message = "must be a repository path such as owner/name")
        String fullPath) {
}
