// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.User;

/**
 * {@code passwordSet} is false for accounts that only sign in through SSO: they have no password to change.
 * {@code pendingEmail}: the address the user asked for, until its link is followed.
 */
public record UserDto(Long id, String username, String email, String firstName, String lastName, boolean admin,
                      boolean passwordSet, String photoUrl, String pendingEmail) {

    public static UserDto of(User user) {
        return new UserDto(user.getId(), user.getUsername(), user.getEmail(), user.getFirstName(),
                user.getLastName(), user.isAdmin(), user.getPasswordHash() != null, PhotoUrls.of(user),
                user.getPendingEmail());
    }
}
