// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CurrentTokenDto;
import org.tbounsiar.kanop.api.dto.TeamProjectDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.PersonalAccessToken;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.KanopBearerAuthenticationToken;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * The one token change a bearer token may make: ending itself. Other token management stays with browser
 * sessions (PersonalAccessTokenService), since a token that ends itself only removes the access of the client
 * already holding it.
 */
@Service
@RequiredArgsConstructor
public class CurrentTokenService {

    static final String PERSONAL_ACCESS_TOKEN = "PERSONAL_ACCESS_TOKEN";
    static final String OAUTH = "OAUTH";
    static final String BROWSER_SESSION = "BROWSER_SESSION";

    private final PersonalAccessTokenRepository personalAccessTokens;
    private final ProjectRepository projectRepository;
    private final OAuth2AuthorizationService authorizations;

    /** What the caller acts with, and its limits: the projects listed are those it may still reach. */
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public CurrentTokenDto current() {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof KanopBearerAuthenticationToken bearer)) {
            return new CurrentTokenDto(BROWSER_SESSION, null, null, List.of(), TokenLevel.WRITE, null, null);
        }
        Jwt jwt = bearer.getToken();
        TokenLimits limits = bearer.getLimits();
        List<TeamProjectDto> projects = limits.projectLimited()
                ? projectRepository.findAllById(limits.projectIds()).stream()
                        .sorted(Comparator.comparing(Project::getPkey))
                        .map(TeamProjectDto::of)
                        .toList()
                : null;
        if (!PersonalAccessTokenService.TOKEN_TYPE.equals(jwt.getClaimAsString(PersonalAccessTokenService.TOKEN_TYPE_CLAIM))) {
            List<String> scopes = jwt.getClaimAsStringList("scope");
            return new CurrentTokenDto(OAUTH, null, null, scopes == null ? List.of() : scopes, limits.level(),
                    projects, jwt.getExpiresAt());
        }
        PersonalAccessToken token = personalAccessTokens.findByJti(jwt.getId()).orElseThrow();
        return new CurrentTokenDto(PERSONAL_ACCESS_TOKEN, token.getId(), token.getName(),
                Arrays.asList(token.getScopes().split(" ")), limits.level(), projects, token.getExpiresAt());
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void revokeCurrent() {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof KanopBearerAuthenticationToken bearer)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "Only a call made with an access token can revoke it");
        }
        Jwt jwt = bearer.getToken();
        Long userId = CurrentUser.id();
        if (PersonalAccessTokenService.TOKEN_TYPE.equals(jwt.getClaimAsString(PersonalAccessTokenService.TOKEN_TYPE_CLAIM))) {
            if (jwt.getId() != null) {
                personalAccessTokens.findByJti(jwt.getId())
                        .filter(token -> token.getUserId().equals(userId) && token.getRevokedAt() == null)
                        .ifPresent(token -> token.setRevokedAt(Instant.now()));
            }
            return;
        }
        // Removing the authorization ends its refresh token too: the client has to be authorized again.
        OAuth2Authorization authorization = authorizations.findByToken(jwt.getTokenValue(), OAuth2TokenType.ACCESS_TOKEN);
        if (authorization != null) {
            authorizations.remove(authorization);
        }
    }
}
