// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.CsrfTokenRequestHandler;

/**
 * CSRF token of browser sessions, double-submitted: a cookie the application reads and echoes in the
 * {@code X-XSRF-TOKEN} header. Browsers keep a {@code __Host-} cookie only when it is Secure, host-only and for the
 * path /, so neither a sibling subdomain nor a man in the middle on plain http can plant a value it knows. The token
 * is read from the header only: a form parameter is what a cross-site form post could carry. Under a base path
 * (KANOP_BASE_PATH) the cookie keeps the path /, which the prefix requires: the pages under the base path still read
 * it, and a path is no boundary between the applications of one origin anyway (they can read each other's pages).
 */
public final class BrowserCsrf {

    public static final String COOKIE_NAME = "__Host-XSRF-TOKEN";

    private BrowserCsrf() {
    }

    // Secure whatever KANOP_COOKIE_SECURE says: the prefix requires it, and browsers keep Secure cookies set by
    // http://localhost, which is where plain http is meant to be used.
    public static CsrfTokenRepository tokenRepository() {
        CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookieName(COOKIE_NAME);
        repository.setCookiePath("/");
        repository.setCookieCustomizer(cookie -> cookie.secure(true));
        return repository;
    }

    static CsrfTokenRequestHandler requestHandler() {
        return new HeaderOnly();
    }

    // No BREACH masking of the request attribute: no page renders the token, the application takes it from the
    // cookie as it is.
    private static final class HeaderOnly extends CsrfTokenRequestAttributeHandler {

        // Without an attribute name the handler reads the token's parameter name, which loads the token: after a
        // login has rotated it, that is what writes the new cookie (the login answer otherwise only clears it).
        HeaderOnly() {
            setCsrfRequestAttributeName(null);
        }

        @Override
        public String resolveCsrfTokenValue(HttpServletRequest request, CsrfToken csrfToken) {
            return request.getHeader(csrfToken.getHeaderName());
        }
    }
}
