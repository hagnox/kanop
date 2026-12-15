// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.dto.validation.AccountEmail;
import org.tbounsiar.kanop.api.dto.validation.AccountName;
import org.tbounsiar.kanop.api.dto.validation.AccountPassword;
import org.tbounsiar.kanop.api.dto.validation.AccountUsername;

/** Without a password the account can only sign in after a password reset, an SSO link or an administrator's action. */
public record CreateUserRequest(
        @AccountUsername String username,
        @AccountEmail String email,
        @AccountName String firstName,
        @AccountName String lastName,
        @AccountPassword String password) implements NewAccount {

    @Override
    public String toString() {
        return "CreateUserRequest[username=" + username + "]";
    }
}
