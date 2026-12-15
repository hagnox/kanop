// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.UserIdentity;

public record LinkedIdentityDto(Long id, String provider, String issuer, String subjectHint, Instant linkedAt) {

    public static LinkedIdentityDto of(UserIdentity identity) {
        String provider = identity.getRegistrationId() == null ? identity.getIssuer() : identity.getRegistrationId();
        return new LinkedIdentityDto(identity.getId(), provider, identity.getIssuer(),
                hint(identity.getSubject()), identity.getCreatedAt());
    }

    private static String hint(String subject) {
        if (subject.length() <= 8) {
            return subject.substring(0, Math.min(2, subject.length())) + "...";
        }
        return subject.substring(0, 4) + "..." + subject.substring(subject.length() - 4);
    }
}
