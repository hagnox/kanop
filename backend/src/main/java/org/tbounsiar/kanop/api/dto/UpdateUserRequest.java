// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.dto.validation.AccountEmail;
import org.tbounsiar.kanop.api.dto.validation.AccountName;
import org.tbounsiar.kanop.api.dto.validation.AccountUsername;

public record UpdateUserRequest(
        @AccountUsername String username,
        @AccountEmail String email,
        @AccountName String firstName,
        @AccountName String lastName) {
}
