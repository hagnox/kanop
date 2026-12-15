// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.User;

public record AdminUserDto(Long id, String username, String email, String firstName, String lastName, boolean admin,
                           boolean enabled, boolean registrationPending, boolean passwordSet, Instant lastLoginAt,
                           String photoUrl, boolean lastAdministrator) {

    /** lastAdministrator: the only active administrator, whose right cannot be revoked. */
    public static AdminUserDto of(User user, boolean lastAdministrator) {
        return new AdminUserDto(user.getId(), user.getUsername(), user.getEmail(), user.getFirstName(),
                user.getLastName(), user.isAdmin(), user.isEnabled(), user.isRegistrationPending(),
                user.getPasswordHash() != null, user.getLastLoginAt(), PhotoUrls.of(user), lastAdministrator);
    }
}
