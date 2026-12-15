// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.tbounsiar.kanop.api.dto.validation.AccountEmail;
import org.tbounsiar.kanop.api.dto.validation.AccountName;
import org.tbounsiar.kanop.api.dto.validation.AccountPassword;
import org.tbounsiar.kanop.api.dto.validation.AccountUsername;

public record RegisterRequest(
        @AccountUsername String username,
        @AccountEmail String email,
        @NotBlank @AccountPassword String password,
        @AccountName String firstName,
        @AccountName String lastName,
        @Pattern(regexp = "en|fr") String language,
        @Size(max = 128) String invitationToken) implements NewAccount {

    @Override
    public String toString() {
        return "RegisterRequest[username=" + username + "]";
    }
}
