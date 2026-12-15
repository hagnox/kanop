// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto.Outcome;

/**
 * A provider call that failed: the outcome, the HTTP status when there was one, and the provider's error code when it
 * may be shown. The message never holds the provider's answer.
 */
public class AssistantProviderException extends RuntimeException {

    private final Outcome outcome;
    private final Integer providerStatus;
    private final String providerCode;

    public AssistantProviderException(Outcome outcome, Integer providerStatus, String providerCode) {
        super("Assistant provider call failed: " + outcome, null, false, false);
        this.outcome = outcome;
        this.providerStatus = providerStatus;
        this.providerCode = providerCode;
    }

    public Outcome outcome() {
        return outcome;
    }

    public Integer providerStatus() {
        return providerStatus;
    }

    public String providerCode() {
        return providerCode;
    }
}
