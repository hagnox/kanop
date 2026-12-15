// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AcceptanceTestRequest(
        @NotBlank @Size(max = 255) String name,
        @Size(max = 1000) String description) {
}
