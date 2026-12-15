// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.User;

// photoUrl: null without photo; the UI then shows the initials.
public record UserSummaryDto(Long id, String username, String firstName, String lastName, String photoUrl) {

    public static UserSummaryDto of(User user) {
        return new UserSummaryDto(user.getId(), user.getUsername(), user.getFirstName(), user.getLastName(),
                PhotoUrls.of(user));
    }
}
