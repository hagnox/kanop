// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import org.tbounsiar.kanop.config.security.Signatures;

/** Headers keyed in lower case, and the raw body the signature covers. */
public record WebhookRequest(Map<String, String> headers, byte[] body) {

    public String header(String name) {
        String value = headers.get(name.toLowerCase(Locale.ROOT));
        return value == null || value.isBlank() ? null : value.strip();
    }

    /**
     * The delivery id when the forge's id header is outside the signature (GitHub, Gitea, Forgejo, GitLab secret
     * token): a captured delivery resent under a new header id must still be a duplicate, so the signed body is
     * the key.
     */
    public String bodyDeliveryId() {
        return "sha256:" + HexFormat.of().formatHex(Signatures.sha256(body));
    }
}
