// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;

/** {@code template} defaults to KEEP_IMPROVE_IDEAS. */
public record OpenRetrospectiveRequest(@NotNull Long sprintId, RetrospectiveTemplate template) {
}
