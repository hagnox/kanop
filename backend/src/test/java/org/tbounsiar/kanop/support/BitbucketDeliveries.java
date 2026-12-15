// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.tbounsiar.kanop.config.security.Signatures;

/**
 * The headers of a Bitbucket Cloud webhook delivery, from its documentation (event payloads and webhook secrets):
 * the event key, the hook and request UUIDs, the attempt number and X-Hub-Signature, "sha256=" + hex HMAC-SHA256
 * of the raw body.
 */
public final class BitbucketDeliveries {

    private BitbucketDeliveries() {
    }

    public static Map<String, String> headers(String event, String delivery, byte[] body, String secret) {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", "Bitbucket-Webhooks/2.0");
        headers.put("X-Event-Key", event);
        headers.put("X-Hook-UUID", "{" + UUID.nameUUIDFromBytes(secret.getBytes(StandardCharsets.UTF_8)) + "}");
        headers.put("X-Request-UUID", delivery);
        headers.put("X-Attempt-Number", "1");
        headers.put("X-Hub-Signature", "sha256=" + HexFormat.of().formatHex(
                Signatures.hmac("HmacSHA256", secret.getBytes(StandardCharsets.UTF_8), body)));
        return headers;
    }
}
