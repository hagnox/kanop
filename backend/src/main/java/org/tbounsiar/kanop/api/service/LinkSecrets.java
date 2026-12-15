// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.Hashes;

// The secret of a link sent by mail and the hash stored in its place: account links and invitations.
@Component
class LinkSecrets {

    private static final int SECRET_BYTES = 32;

    private final SecureRandom random = new SecureRandom();

    String newSecret() {
        byte[] bytes = new byte[SECRET_BYTES];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String secret) {
        return Hashes.sha256Hex(secret.getBytes(StandardCharsets.UTF_8));
    }
}
