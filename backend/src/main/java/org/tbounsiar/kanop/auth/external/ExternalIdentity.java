// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

public record ExternalIdentity(
        String registrationId,
        String issuer,
        String subject,
        String preferredUsername,
        String email,
        String firstName,
        String lastName) {
}
