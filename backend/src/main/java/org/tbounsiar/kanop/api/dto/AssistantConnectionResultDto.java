// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/**
 * Outcome of a connection test, classified: the provider's answer body is never relayed. providerStatus is the
 * provider's HTTP status (null when there was no answer); providerCode is the provider's short error code (such as
 * "authentication_error"), only for a provider on a public address.
 */
public record AssistantConnectionResultDto(boolean ok, Outcome outcome, Integer providerStatus, String providerCode) {

    public enum Outcome {
        OK,
        UNREACHABLE,
        TIMEOUT,
        TLS_FAILED,
        INVALID_ANSWER,
        REDIRECTED,
        AUTH_REFUSED,
        NOT_FOUND,
        MODEL_NOT_OFFERED,
        CLIENT_ERROR,
        SERVER_ERROR
    }

    public static AssistantConnectionResultDto succeeded(int status) {
        return new AssistantConnectionResultDto(true, Outcome.OK, status, null);
    }

    public static AssistantConnectionResultDto failed(Outcome outcome, Integer status, String providerCode) {
        return new AssistantConnectionResultDto(false, outcome, status, providerCode);
    }
}
