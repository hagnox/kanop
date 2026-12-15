// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.PersonalAccessTokenService;
import org.tbounsiar.kanop.common.ReadOnlyTransaction;

/**
 * Whether the credentials a stream was opened with still hold: the request filters checked them once, at
 * connection time, so a long stream re-checks them (session expired or logged out, token expired or revoked,
 * account disabled or locked). Called by the heartbeat thread, never by the dispatcher.
 */
@Component
@RequiredArgsConstructor
class StreamLiveness {

    private final SessionRegistry sessionRegistry;
    private final PersonalAccessTokenRepository tokenRepository;
    private final UserRepository userRepository;
    private final ReadOnlyTransaction readOnly;

    boolean alive(StreamConnection connection) {
        if (connection.sessionId != null) {
            SessionInformation session = sessionRegistry.getSessionInformation(connection.sessionId);
            if (session == null || session.isExpired()) {
                return false;
            }
        }
        return connection.token == null || tokenValid(connection);
    }

    private boolean tokenValid(StreamConnection connection) {
        Instant now = Instant.now();
        if (connection.token.getExpiresAt() != null && !connection.token.getExpiresAt().isAfter(now)) {
            return false;
        }
        Boolean valid = readOnly.execute(() -> {
            User user = userRepository.findById(connection.userId).orElse(null);
            if (user == null || !user.isEnabled()) {
                return false;
            }
            boolean pat = PersonalAccessTokenService.TOKEN_TYPE.equals(
                    connection.token.getClaimAsString(PersonalAccessTokenService.TOKEN_TYPE_CLAIM));
            return !pat || tokenRepository.findByJti(connection.token.getId())
                    .filter(token -> token.getRevokedAt() == null && token.getExpiresAt().isAfter(now))
                    .isPresent();
        });
        return Boolean.TRUE.equals(valid);
    }
}
