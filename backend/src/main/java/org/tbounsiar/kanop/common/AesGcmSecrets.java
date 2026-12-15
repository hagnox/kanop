// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.crypto.encrypt.AesGcmBytesEncryptor;
import org.springframework.security.crypto.encrypt.BytesEncryptor;
import org.springframework.security.crypto.keygen.KeyGenerators;

/**
 * AES-256-GCM (random 96-bit IV per value) for secrets stored in the database. Values are "v1:" +
 * base64(iv + ciphertext + tag), so a later key rotation can tell the generations apart.
 */
public final class AesGcmSecrets {

    private static final String PREFIX = "v1:";
    private static final int KEY_BYTES = 32;

    private final BytesEncryptor encryptor;

    private AesGcmSecrets(BytesEncryptor encryptor) {
        this.encryptor = encryptor;
    }

    /**
     * Null for a missing key; a key that is set but is not the base64 of 32 bytes throws IllegalStateException
     * naming the variable, so a malformed key stops the startup.
     */
    public static AesGcmSecrets ofBase64Key(String key, String variable) {
        if (key == null || key.isBlank()) {
            return null;
        }
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(key.strip());
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException(variable + " must be base64");
        }
        if (bytes.length != KEY_BYTES) {
            throw new IllegalStateException(variable + " must decode to 32 bytes");
        }
        return new AesGcmSecrets(AesGcmBytesEncryptor.withSecretKey(new SecretKeySpec(bytes, "AES"))
                .ivGenerator(KeyGenerators.secureRandom(12))
                .build());
    }

    public String encrypt(String value) {
        return PREFIX + Base64.getEncoder().encodeToString(encryptor.encrypt(value.getBytes(StandardCharsets.UTF_8)));
    }

    /** Throws IllegalArgumentException when the value was not encrypted with this key. */
    public String decrypt(String value) {
        if (!value.startsWith(PREFIX)) {
            throw new IllegalArgumentException("Unknown secret format");
        }
        try {
            byte[] encrypted = Base64.getDecoder().decode(value.substring(PREFIX.length()));
            return new String(encryptor.decrypt(encrypted), StandardCharsets.UTF_8);
        } catch (RuntimeException exception) {
            throw new IllegalArgumentException("Secret not readable with this key");
        }
    }
}
