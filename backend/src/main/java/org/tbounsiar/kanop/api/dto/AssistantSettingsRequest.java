// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.api.model.AssistantSettings;
import org.tbounsiar.kanop.api.model.AssistantUsagePeriod;
import org.tbounsiar.kanop.api.model.AssistantUsageUnit;

/**
 * Every setting at once, except the API key: apiKey null keeps the stored key, a value replaces it (a new
 * provider or host deletes the stored one). consent true records the administrator's consent to send project
 * content to the host of baseUrl. allowedProjectIds empty means every project; usageCap null means no cap.
 */
public record AssistantSettingsRequest(
        @NotNull AssistantProvider provider,
        @NotBlank @Size(max = AssistantSettings.MAX_BASE_URL_LENGTH) String baseUrl,
        @NotBlank @Size(max = AssistantSettings.MAX_MODEL_LENGTH) String model,
        @Size(min = 1, max = AssistantSettings.MAX_API_KEY_LENGTH) String apiKey,
        @NotNull Boolean enabled,
        Boolean consent,
        @NotNull @Size(max = 500) List<@NotNull Long> allowedProjectIds,
        @Positive Long usageCap,
        @NotNull AssistantUsageUnit usageUnit,
        @NotNull AssistantUsagePeriod usagePeriod) {

    @Override
    public String toString() {
        return "AssistantSettingsRequest[provider=" + provider + ", baseUrl=" + baseUrl + ", model=" + model
                + ", apiKey=" + (apiKey == null ? "null" : "[hidden]") + ", enabled=" + enabled + "]";
    }
}
