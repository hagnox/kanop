// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.AesGcmSecrets;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * Encryption of the forge credentials and webhook secrets stored in scm_connection ({@link AesGcmSecrets}). A
 * missing key leaves the application usable; only storing or reading a secret then fails. A key that is set but
 * malformed stops the startup.
 */
@Slf4j
@Component
public class ScmSecretCipher {

    private final AesGcmSecrets secrets;

    public ScmSecretCipher(KanopProperties properties) {
        secrets = AesGcmSecrets.ofBase64Key(properties.scm().encryptionKey(), "KANOP_SCM_ENCRYPTION_KEY");
        if (secrets == null) {
            log.info("KANOP_SCM_ENCRYPTION_KEY is not set: forge connections cannot store secrets");
        }
    }

    public boolean available() {
        return secrets != null;
    }

    public String encrypt(String value) {
        return require().encrypt(value);
    }

    /** Null for a null value; 503 SCM_SECRET_UNREADABLE when it was not encrypted with the current key. */
    public String decrypt(String value) {
        if (value == null) {
            return null;
        }
        AesGcmSecrets current = require();
        try {
            return current.decrypt(value);
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.SCM_SECRET_UNREADABLE,
                    "A stored forge secret cannot be read with the configured KANOP_SCM_ENCRYPTION_KEY: enter it again");
        }
    }

    private AesGcmSecrets require() {
        if (secrets == null) {
            throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.SCM_ENCRYPTION_KEY_MISSING,
                    "Forge secrets cannot be stored: KANOP_SCM_ENCRYPTION_KEY is not configured on the server");
        }
        return secrets;
    }
}
