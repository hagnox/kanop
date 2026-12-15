// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.oidc.OidcScopes;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsent;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.dto.OAuthConsentDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/**
 * The details of the consent page. Display only: the authorization server checks the consent post itself against
 * the pending authorization (state, client, requested scopes), so nothing here grants anything.
 */
@Service
@RequiredArgsConstructor
public class OAuthConsentService {

    private final RegisteredClientRepository clients;
    private final OAuth2AuthorizationConsentService consents;
    private final ProgrammaticAccess programmaticAccess;

    // scope as the authorization endpoint passes it: space separated. Scopes the client may not ask for are left
    // out; the consents are keyed by the authentication name, as the authorization server keys them.
    @PreAuthorize("isAuthenticated()")
    public OAuthConsentDto details(String clientId, String scope) {
        RegisteredClient client = clientId == null ? null : clients.findByClientId(clientId);
        if (client == null) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND, "Unknown OAuth client");
        }
        if (programmaticAccess.closedTo(client)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.MCP_SERVER_DISABLED,
                    ProgrammaticAccess.MCP_DISABLED_MESSAGE);
        }
        OAuth2AuthorizationConsent current = consents.findById(client.getId(),
                SecurityContextHolder.getContext().getAuthentication().getName());
        Set<String> approved = current == null ? Set.of() : current.getScopes();
        List<String> requested = Arrays.stream(scope == null ? new String[0] : scope.trim().split("\\s+"))
                .filter(client.getScopes()::contains)
                .filter(name -> !OidcScopes.OPENID.equals(name))
                .distinct()
                .toList();
        return new OAuthConsentDto(client.getClientId(), client.getClientName(),
                requested.stream().filter(name -> !approved.contains(name)).toList(),
                requested.stream().filter(approved::contains).toList());
    }
}
