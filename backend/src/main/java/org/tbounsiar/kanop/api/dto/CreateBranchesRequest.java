// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * repositoryIds null or empty: the distinct repositories of the story's tasks, or every repository
 * linked to the project when no task names one.
 */
public record CreateBranchesRequest(@Size(max = 100) List<@NotNull Long> repositoryIds) {
}
