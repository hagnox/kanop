// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import org.tbounsiar.kanop.config.security.Signatures;

/**
 * The headers of a Gitea or Forgejo webhook delivery (type Gitea / Forgejo, recorded from Forgejo 17.0.2;
 * Gitea's from its services/webhook/deliver.go): the GitHub ones plus the forge's own, all with the same
 * values. Forgejo adds X-Forgejo-* to the X-Gitea-* set.
 */
public final class GiteaDeliveries {

    private GiteaDeliveries() {
    }

    public static Map<String, String> headers(String forge, String event, String delivery, byte[] body,
                                              String secret) {
        String signature = HexFormat.of().formatHex(
                Signatures.hmac("HmacSHA256", secret.getBytes(StandardCharsets.UTF_8), body));
        Map<String, String> headers = new LinkedHashMap<>();
        if (forge.equals("Forgejo")) {
            headers.put("X-Forgejo-Event", event);
            headers.put("X-Forgejo-Delivery", delivery);
            headers.put("X-Forgejo-Signature", signature);
        } else if (!forge.equals("Gitea")) {
            throw new IllegalArgumentException("Gitea or Forgejo, not " + forge);
        }
        headers.put("X-Gitea-Event", event);
        headers.put("X-Gitea-Delivery", delivery);
        headers.put("X-Gitea-Signature", signature);
        headers.put("X-GitHub-Event", event);
        headers.put("X-GitHub-Delivery", delivery);
        headers.put("X-Hub-Signature-256", "sha256=" + signature);
        return headers;
    }
}
