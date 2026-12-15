// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.model.AuditSettings;

public record AuditSettingsDto(
        @NotNull @Min(AuditSettings.MIN_RETENTION_DAYS) @Max(AuditSettings.MAX_RETENTION_DAYS) Integer retentionDays) {
}
