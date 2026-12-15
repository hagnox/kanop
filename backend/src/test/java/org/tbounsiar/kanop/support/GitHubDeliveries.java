// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;
import org.tbounsiar.kanop.config.security.Signatures;

// The headers GitHub sends with a webhook delivery: X-Hub-Signature-256 is the hex HMAC-SHA256 of the body only.
public final class GitHubDeliveries {

    private GitHubDeliveries() {
    }

    public static Map<String, String> headers(String event, String delivery, byte[] body, String secret) {
        byte[] mac = Signatures.hmac("HmacSHA256", secret.getBytes(StandardCharsets.UTF_8), body);
        return Map.of("X-GitHub-Event", event, "X-GitHub-Delivery", delivery,
                "X-Hub-Signature-256", "sha256=" + HexFormat.of().formatHex(mac));
    }
}
