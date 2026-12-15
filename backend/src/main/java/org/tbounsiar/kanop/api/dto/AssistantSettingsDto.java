// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.api.model.AssistantUsagePeriod;
import org.tbounsiar.kanop.api.model.AssistantUsageUnit;

/**
 * The assistant settings as read back: the API key never appears, apiKeyStored only says one is stored. consent
 * is null until an administrator consented for the current provider origin; allowedProjectIds empty means every
 * project; usageCap null means no cap.
 */
public record AssistantSettingsDto(
        AssistantProvider provider,
        String baseUrl,
        String model,
        boolean apiKeyStored,
        boolean enabled,
        Consent consent,
        List<Long> allowedProjectIds,
        Long usageCap,
        AssistantUsageUnit usageUnit,
        AssistantUsagePeriod usagePeriod,
        Usage usage) {

    /** origin is scheme://host[:port] of the base URL the consent was given for. */
    public record Consent(String origin, Instant givenAt, String givenBy) {
    }

    /** used counts usageUnit since periodStart; it starts again from 0 at resetsAt. */
    public record Usage(long used, Instant periodStart, Instant resetsAt) {
    }
}
