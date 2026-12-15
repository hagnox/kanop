// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Issue numbers of one repository (GitHub number, GitLab iid), at most 100 per import. */
public record ImportIssuesRequest(@NotEmpty @Size(max = 100) List<@NotNull @Positive Long> numbers) {
}
