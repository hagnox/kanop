// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Names of the stories a story is split into: the first renames the story itself, the others are
 * new stories.
 */
public record SplitRequest(
        @NotNull @Size(min = 2, max = 10) List<@NotBlank @Size(max = 100) String> names) {
}
