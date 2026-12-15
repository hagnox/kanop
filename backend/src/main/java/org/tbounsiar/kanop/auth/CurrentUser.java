// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth;

import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.oauth2.server.resource.authentication.AbstractOAuth2TokenAuthenticationToken;

public final class CurrentUser {

    private CurrentUser() {
    }

    public static Optional<KanopPrincipal> get() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && authentication.getPrincipal() instanceof KanopPrincipal principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public static KanopPrincipal require() {
        return get().orElseThrow(() -> new AuthenticationCredentialsNotFoundException("No authenticated user"));
    }

    public static Long id() {
        return require().id();
    }

    public static Long idOrNull() {
        return get().map(KanopPrincipal::id).orElse(null);
    }

    /** True when the request is authenticated by a bearer token (personal access token or OAuth). */
    public static boolean viaToken() {
        return SecurityContextHolder.getContext().getAuthentication() instanceof AbstractOAuth2TokenAuthenticationToken<?>;
    }
}
