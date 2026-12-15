// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.security.Principal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.OAuth2DeviceCode;
import org.springframework.security.oauth2.core.OAuth2RefreshToken;
import org.springframework.security.oauth2.core.OAuth2Token;
import org.springframework.security.oauth2.core.OAuth2UserCode;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.server.authorization.InMemoryOAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationCode;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.auth.AfterCommit;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * The authorization server's store of authorizations (pending requests, codes, tokens), in memory like the one it
 * creates by default, which can also drop every authorization of a user and evicts the authorizations whose codes
 * and tokens have all expired. Single node, emptied by a restart.
 */
@Component
public class KanopAuthorizationService implements OAuth2AuthorizationService {

    private static final Duration SWEEP_INTERVAL = Duration.ofMinutes(10);
    private static final List<Class<? extends OAuth2Token>> TOKEN_TYPES = List.of(OAuth2AuthorizationCode.class,
            OAuth2AccessToken.class, OAuth2RefreshToken.class, OidcIdToken.class, OAuth2DeviceCode.class,
            OAuth2UserCode.class);

    private final OAuth2AuthorizationService store = new InMemoryOAuth2AuthorizationService();
    // id -> user id, null for an authorization without a Kanop user
    private final Map<String, Long> owners = new HashMap<>();
    private final Map<String, Instant> removedAt = new HashMap<>();
    private final Duration removedIdRetention;
    private final Clock clock;
    private final BackgroundPoller sweeper = new BackgroundPoller("kanop-oauth-sweep", this::sweep);

    // The system clock, not the application Clock bean: the authorization server issues and checks codes and tokens
    // against the system time, so their expiry and lifetimes are judged on that time too.
    @Autowired
    public KanopAuthorizationService(KanopProperties properties) {
        this(longestLifetime(TokenConfig.tokenSettings(properties.auth().token().accessTokenTtl(),
                properties.auth().token().refreshTokenTtl())), Clock.systemUTC());
    }

    KanopAuthorizationService(Duration removedIdRetention, Clock clock) {
        this.removedIdRetention = removedIdRetention;
        this.clock = clock;
    }

    @PostConstruct
    void start() {
        sweeper.start(SWEEP_INTERVAL);
    }

    @PreDestroy
    void stop() throws InterruptedException {
        sweeper.stop();
    }

    // A removed authorization saved back later is no threat once every code or token it could hold has expired.
    static Duration longestLifetime(TokenSettings settings) {
        return Stream.of(settings.getAuthorizationCodeTimeToLive(), settings.getAccessTokenTimeToLive(),
                        settings.getRefreshTokenTimeToLive(), settings.getDeviceCodeTimeToLive())
                .max(Duration::compareTo).orElseThrow();
    }

    // A token request that read an authorization before removeAll saves it back afterwards under the same id
    // (consent, code exchange): that save is dropped, so a request in flight cannot restore the grant. The writes
    // are serialized so that the check and the save cannot interleave with a removal.
    @Override
    public synchronized void save(OAuth2Authorization authorization) {
        forgetExpiredRemovals();
        if (removedAt.containsKey(authorization.getId())) {
            return;
        }
        if (fullyExpired(authorization)) {
            remove(authorization);
            return;
        }
        store.save(authorization);
        owners.put(authorization.getId(), userId(authorization));
    }

    @Override
    public synchronized void remove(OAuth2Authorization authorization) {
        store.remove(authorization);
        owners.remove(authorization.getId());
    }

    @Override
    public OAuth2Authorization findById(String id) {
        return store.findById(id);
    }

    @Override
    public OAuth2Authorization findByToken(String token, OAuth2TokenType tokenType) {
        return store.findByToken(token, tokenType);
    }

    /** Removes every authorization of the user; inside a transaction, once it is committed. */
    public void removeAll(Long userId) {
        AfterCommit.run(() -> removeNow(userId));
    }

    // Also forgets the authorizations the SAS store dropped on its own: it keeps at most 100 without an access token.
    synchronized void sweep() {
        forgetExpiredRemovals();
        for (String id : List.copyOf(owners.keySet())) {
            OAuth2Authorization authorization = store.findById(id);
            if (authorization == null) {
                owners.remove(id);
            } else if (fullyExpired(authorization)) {
                remove(authorization);
            }
        }
    }

    synchronized int trackedAuthorizations() {
        return owners.size();
    }

    synchronized int rememberedRemovals() {
        return removedAt.size();
    }

    private synchronized void removeNow(Long userId) {
        forgetExpiredRemovals();
        Instant now = clock.instant();
        List<String> ids = owners.entrySet().stream()
                .filter(entry -> Objects.equals(entry.getValue(), userId))
                .map(Map.Entry::getKey)
                .toList();
        for (String id : ids) {
            removedAt.put(id, now);
            owners.remove(id);
            OAuth2Authorization authorization = store.findById(id);
            if (authorization != null) {
                store.remove(authorization);
            }
        }
    }

    private void forgetExpiredRemovals() {
        Instant limit = clock.instant().minus(removedIdRetention);
        removedAt.values().removeIf(removal -> removal.isBefore(limit));
    }

    // Without any code or token it is a pending request, left to the store's own bound.
    private boolean fullyExpired(OAuth2Authorization authorization) {
        Instant now = clock.instant();
        List<OAuth2Authorization.Token<?>> tokens = TOKEN_TYPES.stream()
                .<OAuth2Authorization.Token<?>>map(authorization::getToken)
                .filter(Objects::nonNull)
                .toList();
        return !tokens.isEmpty() && tokens.stream().allMatch(token -> {
            Instant expiresAt = token.getToken().getExpiresAt();
            return expiresAt != null && now.isAfter(expiresAt);
        });
    }

    // Keyed by user id rather than principal name: the name is the username, which an administrator can change.
    private static Long userId(OAuth2Authorization authorization) {
        Object principal = authorization.getAttribute(Principal.class.getName());
        return principal instanceof Authentication authentication
                && authentication.getPrincipal() instanceof KanopPrincipal kanop ? kanop.id() : null;
    }
}
