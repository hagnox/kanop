// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScmAccount;

/** The caller's own account on a connection. */
public record ForgeAccountDto(Long id, String login, boolean confirmed, Instant confirmedAt) {

    public static ForgeAccountDto of(ScmAccount account) {
        return new ForgeAccountDto(account.getId(), account.getLogin(), account.isConfirmed(), account.getConfirmedAt());
    }
}
