// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScmAccount;

/** An account claimed on a connection, as its project's Product Owner and Scrum Master see it. */
public record ConnectionAccountDto(Long id, UserSummaryDto user, String login, boolean confirmed, Instant confirmedAt,
                                   UserSummaryDto confirmedBy) {

    public static ConnectionAccountDto of(ScmAccount account) {
        return new ConnectionAccountDto(account.getId(), UserSummaryDto.of(account.getUser()), account.getLogin(),
                account.isConfirmed(), account.getConfirmedAt(),
                account.getConfirmedBy() == null ? null : UserSummaryDto.of(account.getConfirmedBy()));
    }
}
