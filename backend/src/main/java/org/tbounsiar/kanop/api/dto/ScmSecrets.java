// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** Limits and masking shared by the connection requests. */
public final class ScmSecrets {

    public static final int MAX_CREDENTIAL_LENGTH = 2000;
    // Long enough that the secret cannot be guessed through the webhook endpoint.
    public static final int MIN_WEBHOOK_SECRET_LENGTH = 16;
    public static final int MAX_WEBHOOK_SECRET_LENGTH = 500;

    private ScmSecrets() {
    }

    static String mask(String secret) {
        return secret == null ? "null" : "***";
    }
}
