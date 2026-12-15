// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AccountToken;
import org.tbounsiar.kanop.api.model.AccountToken.Purpose;
import org.tbounsiar.kanop.api.repository.AccountTokenRepository;

// The single-use links mailed to an account (password reset, e-mail verification): a random secret goes into the
// mail, its SHA-256 into the database. Package-private use by services that enforce their own authorization.
@Component
@RequiredArgsConstructor
class AccountTokens {

    static final Duration RATE_WINDOW = Duration.ofHours(1);

    private final AccountTokenRepository tokens;
    private final LinkSecrets secrets;

    /** The secret of a new link, or nothing once the user already got maxPerHour links of this purpose. */
    Optional<String> issue(Long userId, Purpose purpose, Duration ttl, int maxPerHour) {
        Instant now = Instant.now();
        if (tokens.countByUserIdAndPurposeAndCreatedAtAfter(userId, purpose, now.minus(RATE_WINDOW)) >= maxPerHour) {
            return Optional.empty();
        }
        String secret = secrets.newSecret();
        AccountToken token = new AccountToken();
        token.setUserId(userId);
        token.setPurpose(purpose);
        token.setTokenHash(LinkSecrets.hash(secret));
        token.setExpiresAt(now.plus(ttl));
        tokens.save(token);
        return Optional.of(secret);
    }

    /**
     * The user of an unused and unexpired link, which is then used up together with the user's other links of the
     * same purpose. The claim is atomic: two requests with one link cannot both get the user.
     */
    Optional<Long> redeem(String secret, Purpose purpose) {
        Instant now = Instant.now();
        return tokens.findByTokenHashAndPurpose(LinkSecrets.hash(secret), purpose)
                .filter(token -> token.getUsedAt() == null && token.getExpiresAt().isAfter(now))
                .filter(token -> tokens.markUsed(token.getId(), now) == 1)
                .map(token -> {
                    tokens.invalidateAll(token.getUserId(), purpose, now);
                    return token.getUserId();
                });
    }

    /** Uses up the user's unused links of this purpose. */
    void revokeAll(Long userId, Purpose purpose) {
        tokens.invalidateAll(userId, purpose, Instant.now());
    }
}
