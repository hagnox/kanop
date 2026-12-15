// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import java.io.Serial;
import java.io.Serializable;
import java.time.Instant;

public record LinkIntent(Long userId, String registrationId, Instant expiresAt) implements Serializable {

    public static final String ATTRIBUTE = "KANOP_SSO_LINK_INTENT";
    public static final String LINKED_REQUEST_ATTRIBUTE = "KANOP_SSO_LINKED";

    @Serial
    private static final long serialVersionUID = 1L;
}
