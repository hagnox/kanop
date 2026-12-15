// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;

public record ProgrammaticAccessUpdateRequest(@NotNull Boolean personalTokensEnabled, @NotNull Boolean mcpEnabled) {
}
