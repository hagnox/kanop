// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;

public record TaskBlockedRequest(@NotNull Boolean blocked) {
}
