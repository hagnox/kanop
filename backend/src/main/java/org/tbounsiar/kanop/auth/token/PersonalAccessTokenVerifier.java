// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.PersonalAccessToken;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;

/** Runs while the bearer token is being authenticated, before any user is in the security context. */
@Slf4j
@Component
@RequiredArgsConstructor
public class PersonalAccessTokenVerifier {

    private static final Duration TOUCH_INTERVAL = Duration.ofMinutes(1);

    private final PersonalAccessTokenRepository repository;
    private final PublicEndpoints endpoints;
    private final PlatformTransactionManager transactionManager;

    public static final String LEVEL_CLAIM = "kanop_level";
    public static final String PROJECTS_CLAIM = "kanop_projects";

    /** Checks the token against its stored row and returns the limits stored there, never the ones claimed. */
    public TokenLimits verify(Jwt jwt, Long userId) {
        Instant now = Instant.now();
        String jti = jwt.getId();
        PersonalAccessToken token = jti == null ? null : repository.findByJti(jti).orElse(null);
        boolean valid = token != null
                && token.getUserId().equals(userId)
                && token.getRevokedAt() == null
                && token.getExpiresAt().isAfter(now)
                && endpoints.issuer().equals(jwt.getIssuer() == null ? null : jwt.getIssuer().toString())
                && jwt.getAudience() != null && jwt.getAudience().contains(endpoints.mcpResource())
                && claimsMatch(jwt, token.limits());
        if (!valid) {
            throw new InvalidBearerTokenException("The personal access token is not valid");
        }
        recordUse(token.getId(), now);
        return token.limits();
    }

    // Tokens minted before the limits existed carry no claim: their row says write on every project. A deleted
    // project leaves the stored list, so the claimed list may hold more ids than the row, never fewer.
    private static boolean claimsMatch(Jwt jwt, TokenLimits stored) {
        String level = jwt.getClaimAsString(LEVEL_CLAIM);
        if (!(level == null ? TokenLevel.WRITE : parse(level)).equals(stored.level())) {
            return false;
        }
        Object projects = jwt.getClaims().get(PROJECTS_CLAIM);
        if (projects == null) {
            return !stored.projectLimited();
        }
        if (!stored.projectLimited() || !(projects instanceof Collection<?> claimed)) {
            return false;
        }
        Set<Long> ids = new HashSet<>();
        for (Object id : claimed) {
            if (!(id instanceof Number number)) {
                return false;
            }
            ids.add(number.longValue());
        }
        return ids.containsAll(stored.projectIds());
    }

    private static TokenLevel parse(String level) {
        try {
            return TokenLevel.valueOf(level.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private void recordUse(Long id, Instant now) {
        try {
            TransactionTemplate template = new TransactionTemplate(transactionManager);
            template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            template.executeWithoutResult(status -> repository.touch(id, now, now.minus(TOUCH_INTERVAL)));
        } catch (RuntimeException exception) {
            log.warn("Could not record the use of a personal access token: {}", exception.getClass().getName());
        }
    }
}
