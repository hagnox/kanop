// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import static org.assertj.core.api.Assertions.assertThat;

import java.security.Principal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.OAuth2RefreshToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationCode;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.support.TestClock;

class KanopAuthorizationServiceTest {

    private static final Duration RETENTION = Duration.ofHours(8);
    private static final Duration CODE_TTL = Duration.ofMinutes(5);
    private static final Duration ACCESS_TTL = Duration.ofMinutes(15);
    private static final Duration REFRESH_TTL = Duration.ofHours(8);
    private static final long USER_ID = 7L;

    private final TestClock clock = new TestClock();
    private KanopAuthorizationService service;

    @BeforeEach
    void setUp() {
        clock.stop();
        service = new KanopAuthorizationService(RETENTION, clock);
    }

    @Test
    void anAuthorizationSavedBackAfterItsRemovalIsDropped() {
        OAuth2Authorization authorization = authorization("grant-1");
        service.save(authorization);

        service.removeAll(USER_ID);
        clock.advance(RETENTION.minusMinutes(1));
        service.save(authorization);

        assertThat(service.findById("grant-1")).isNull();
        assertThat(service.rememberedRemovals()).isEqualTo(1);
    }

    @Test
    void aRemovedIdIsForgottenOnceTheLongestLifetimeHasPassed() {
        service.save(authorization("grant-1"));
        service.save(authorization("grant-2"));
        service.removeAll(USER_ID);

        clock.advance(RETENTION.plusSeconds(1));
        service.save(authorization("grant-3"));

        assertThat(service.rememberedRemovals()).isZero();
        assertThat(service.findById("grant-3")).isNotNull();
    }

    @Test
    void theRetentionIsTheLongestCodeOrTokenLifetime() {
        assertThat(KanopAuthorizationService.longestLifetime(TokenConfig.tokenSettings(
                Duration.ofMinutes(15), Duration.ofHours(8)))).isEqualTo(Duration.ofHours(8));
        assertThat(KanopAuthorizationService.longestLifetime(TokenConfig.tokenSettings(
                Duration.ofMinutes(1), Duration.ofMinutes(2)))).isEqualTo(Duration.ofMinutes(5));
    }

    @Test
    void theSweepEvictsAnAuthorizationWhoseCodeAndTokensHaveAllExpired() {
        service.save(granted("grant-1", clock.instant()));

        clock.advance(REFRESH_TTL.plusSeconds(1));
        service.sweep();

        assertThat(service.findById("grant-1")).isNull();
        assertThat(service.findByToken("access-grant-1", OAuth2TokenType.ACCESS_TOKEN)).isNull();
        assertThat(service.findByToken("refresh-grant-1", OAuth2TokenType.REFRESH_TOKEN)).isNull();
        assertThat(service.trackedAuthorizations()).isZero();
    }

    @Test
    void theSweepKeepsAnAuthorizationWithALiveRefreshToken() {
        service.save(granted("grant-1", clock.instant()));

        clock.advance(ACCESS_TTL.plusHours(1));
        service.sweep();

        assertThat(service.findByToken("refresh-grant-1", OAuth2TokenType.REFRESH_TOKEN)).isNotNull();
        assertThat(service.trackedAuthorizations()).isEqualTo(1);
    }

    @Test
    void aFullyExpiredAuthorizationIsNotKeptOnSave() {
        OAuth2Authorization live = granted("grant-1", clock.instant());
        service.save(live);

        clock.advance(REFRESH_TTL.plusSeconds(1));
        service.save(granted("grant-2", clock.instant().minus(REFRESH_TTL.plusSeconds(1))));
        service.save(live);

        assertThat(service.findById("grant-1")).isNull();
        assertThat(service.findById("grant-2")).isNull();
        assertThat(service.trackedAuthorizations()).isZero();
    }

    @Test
    void anAuthorizationWithoutCodeOrTokenIsLeftToTheStoreBound() {
        service.save(pending("request-1"));

        clock.advance(Duration.ofDays(1));
        service.sweep();

        assertThat(service.findById("request-1")).isNotNull();
    }

    @Test
    void theSweepForgetsAuthorizationsTheStoreHasDropped() {
        // The SAS store keeps at most 100 authorizations that have no access token yet, dropping the oldest.
        IntStream.rangeClosed(1, 101).forEach(index -> service.save(pending("request-" + index)));

        service.sweep();

        assertThat(service.findById("request-1")).isNull();
        assertThat(service.trackedAuthorizations()).isEqualTo(100);
    }

    private OAuth2Authorization granted(String id, Instant issuedAt) {
        return OAuth2Authorization.from(authorization(id))
                .token(new OAuth2AuthorizationCode("code-" + id, issuedAt, issuedAt.plus(CODE_TTL)))
                .accessToken(new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, "access-" + id, issuedAt,
                        issuedAt.plus(ACCESS_TTL)))
                .refreshToken(new OAuth2RefreshToken("refresh-" + id, issuedAt, issuedAt.plus(REFRESH_TTL)))
                .build();
    }

    private static OAuth2Authorization pending(String id) {
        return OAuth2Authorization.from(authorization(id)).attribute(OAuth2ParameterNames.STATE, "state-" + id).build();
    }

    private static OAuth2Authorization authorization(String id) {
        RegisteredClient client = RegisteredClient.withId("client")
                .clientId("kanop-mcp")
                .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://127.0.0.1/callback")
                .build();
        KanopPrincipal principal = new KanopPrincipal(USER_ID, "alice", false, null, true);
        return OAuth2Authorization.withRegisteredClient(client)
                .id(id)
                .principalName("alice")
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .attribute(Principal.class.getName(),
                        UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of()))
                .build();
    }
}
