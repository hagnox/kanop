// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.AesGcmSecrets;
import org.tbounsiar.kanop.config.AssistantProperties;

/**
 * Encryption of the model provider API key ({@link AesGcmSecrets}, key kanop.assistant.encryption-key). A missing
 * key only stops storing or using an API key; a malformed one stops the startup.
 */
@Slf4j
@Component
public class AssistantKeyCipher {

    private static final String VARIABLE = "KANOP_ASSISTANT_ENCRYPTION_KEY";

    private final AesGcmSecrets secrets;

    public AssistantKeyCipher(AssistantProperties properties) {
        secrets = AesGcmSecrets.ofBase64Key(properties.encryptionKey(), VARIABLE);
        if (secrets == null) {
            log.info("Neither KANOP_ASSISTANT_ENCRYPTION_KEY nor KANOP_SCM_ENCRYPTION_KEY is set: the assistant"
                    + " cannot store a provider API key");
        }
    }

    public String encrypt(String value) {
        return require().encrypt(value);
    }

    /** Null for a null value; 503 ASSISTANT_KEY_UNREADABLE when it was not encrypted with the current key. */
    public String decrypt(String value) {
        if (value == null) {
            return null;
        }
        AesGcmSecrets current = require();
        try {
            return current.decrypt(value);
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.ASSISTANT_KEY_UNREADABLE,
                    "The stored provider API key cannot be read with the configured " + VARIABLE + ": enter it again");
        }
    }

    private AesGcmSecrets require() {
        if (secrets == null) {
            throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.ASSISTANT_ENCRYPTION_KEY_MISSING,
                    "The provider API key cannot be stored: " + VARIABLE + " is not configured on the server");
        }
        return secrets;
    }
}
