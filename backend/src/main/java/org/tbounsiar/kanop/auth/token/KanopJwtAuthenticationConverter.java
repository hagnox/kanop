// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import lombok.RequiredArgsConstructor;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.PersonalAccessTokenService;
import org.tbounsiar.kanop.auth.KanopPrincipal;

@Component
@RequiredArgsConstructor
public class KanopJwtAuthenticationConverter implements Converter<Jwt, KanopBearerAuthenticationToken> {

    private final UserRepository userRepository;
    private final PersonalAccessTokenVerifier personalAccessTokens;
    private final OAuth2AuthorizationService authorizations;
    private final JwtGrantedAuthoritiesConverter scopes = new JwtGrantedAuthoritiesConverter();

    @Override
    public KanopBearerAuthenticationToken convert(Jwt jwt) {
        long userId;
        try {
            userId = Long.parseLong(jwt.getSubject());
        } catch (NumberFormatException exception) {
            throw invalid();
        }
        User user = userRepository.findById(userId).orElseThrow(this::invalid);
        if (!user.isEnabled()) {
            throw invalid();
        }
        TokenLimits limits = TokenLimits.NONE;
        if (PersonalAccessTokenService.TOKEN_TYPE.equals(jwt.getClaimAsString(PersonalAccessTokenService.TOKEN_TYPE_CLAIM))) {
            limits = personalAccessTokens.verify(jwt, userId);
        } else if (!heldByAuthorization(jwt)) {
            throw new InvalidBearerTokenException("The access token is no longer valid");
        }
        // Administration spans every project: a token limited to some projects acts as its owner without it.
        KanopPrincipal principal = limits.projectLimited()
                ? new KanopPrincipal(user.getId(), user.getUsername(), false, null, true)
                : KanopPrincipal.of(user);
        return new KanopBearerAuthenticationToken(jwt, principal, scopes.convert(jwt), limits);
    }

    // The signature and the expiry alone would keep an access token valid after its authorization was removed
    // (password change or reset): the authorization server's store decides, as on its own userinfo endpoint.
    private boolean heldByAuthorization(Jwt jwt) {
        OAuth2Authorization authorization =
                authorizations.findByToken(jwt.getTokenValue(), OAuth2TokenType.ACCESS_TOKEN);
        return authorization != null && authorization.getAccessToken() != null
                && authorization.getAccessToken().isActive();
    }

    private AuthenticationException invalid() {
        return new InvalidBearerTokenException("The token does not identify an active user");
    }
}
