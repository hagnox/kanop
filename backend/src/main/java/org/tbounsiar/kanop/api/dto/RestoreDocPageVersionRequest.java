// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** baseVersion: the current version the client saw; a newer one is a conflict. */
public record RestoreDocPageVersionRequest(@NotNull @Min(1) Integer baseVersion) {
}
