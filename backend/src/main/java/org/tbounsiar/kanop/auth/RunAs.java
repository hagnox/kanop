// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth;

import java.util.function.Supplier;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Work done on behalf of a user outside any request (scripts, forge events): the security context holds
 * that user, so every service call is authorized exactly like a request of that user.
 */
public final class RunAs {

    private RunAs() {
    }

    public static SecurityContext contextOf(KanopPrincipal principal) {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(principal, null,
                principal.getAuthorities()));
        return context;
    }

    public static <T> T call(KanopPrincipal principal, Supplier<T> action) {
        SecurityContext previous = SecurityContextHolder.getContext();
        SecurityContextHolder.setContext(contextOf(principal));
        try {
            return action.get();
        } finally {
            if (previous.getAuthentication() == null) {
                SecurityContextHolder.clearContext();
            } else {
                SecurityContextHolder.setContext(previous);
            }
        }
    }
}
