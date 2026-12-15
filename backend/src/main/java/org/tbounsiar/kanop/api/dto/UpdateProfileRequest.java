// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.dto.validation.AccountEmail;
import org.tbounsiar.kanop.api.dto.validation.AccountName;

/** currentPassword is read only when the e-mail changes. */
public record UpdateProfileRequest(
        @AccountEmail String email,
        @AccountName String firstName,
        @AccountName String lastName,
        String currentPassword) {

    @Override
    public String toString() {
        return "UpdateProfileRequest[email=" + email + ", firstName=" + firstName + ", lastName=" + lastName
                + ", currentPassword=***]";
    }
}
