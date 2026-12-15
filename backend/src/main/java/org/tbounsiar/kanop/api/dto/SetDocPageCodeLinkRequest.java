// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.DocPageCodeLink;

/** Paths are relative to the repository root: a file, a folder, or a pattern with *, ** and ?. */
public record SetDocPageCodeLinkRequest(
        @NotNull Long repositoryId,
        @NotNull @Size(min = 1, max = DocPageCodeLink.MAX_PATHS)
        List<@NotBlank @Size(max = DocPageCodeLink.MAX_PATH_LENGTH) String> paths) {
}
