// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Primitives shared by every caller authenticated by a signature or a shared secret (script
 * endpoints, forge webhooks). Comparisons are constant-time.
 */
public final class Signatures {

    private Signatures() {
    }

    /** HMAC of the concatenated parts; throws IllegalStateException when the algorithm is unavailable. */
    public static byte[] hmac(String algorithm, byte[] key, byte[]... parts) {
        try {
            Mac mac = Mac.getInstance(algorithm);
            mac.init(new SecretKeySpec(key, algorithm));
            for (byte[] part : parts) {
                mac.update(part);
            }
            return mac.doFinal();
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Signature algorithm unavailable", exception);
        }
    }

    public static boolean matches(byte[] expected, byte[] received) {
        return expected != null && received != null && MessageDigest.isEqual(expected, received);
    }

    // Digests have a fixed length, so the comparison time does not reveal the secret length either.
    public static boolean secretMatches(String expected, String received) {
        return expected != null && received != null && MessageDigest.isEqual(sha256(expected), sha256(received));
    }

    public static byte[] sha256(String value) {
        return sha256(value.getBytes(StandardCharsets.UTF_8));
    }

    public static byte[] sha256(byte[] value) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(value);
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException(exception);
        }
    }

    /** Null when the value is not valid hexadecimal. */
    public static byte[] decodeHex(String value) {
        try {
            return HexFormat.of().parseHex(value.toLowerCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    /** Null when the value is not valid base64. */
    public static byte[] decodeBase64(String value) {
        try {
            return Base64.getDecoder().decode(value);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }
}
