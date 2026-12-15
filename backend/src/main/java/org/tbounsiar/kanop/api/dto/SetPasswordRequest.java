// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import org.tbounsiar.kanop.api.dto.validation.AccountPassword;

public record SetPasswordRequest(@NotBlank @AccountPassword String password) {

    @Override
    public String toString() {
        return "SetPasswordRequest[password=***]";
    }
}
