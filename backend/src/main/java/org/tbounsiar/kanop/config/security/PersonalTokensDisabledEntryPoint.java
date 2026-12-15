// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.jwt.JwtValidationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.auth.token.ResourceServerDecoders;

/**
 * A token refused only because personal access tokens are off answers 403 with its own code and message, which
 * the command line prints as is: a 401 would tell the client to sign in again, which cannot help. Any other
 * failure (also a token that is invalid besides) goes to the bearer entry point.
 */
final class PersonalTokensDisabledEntryPoint implements AuthenticationEntryPoint {

    private static final String MESSAGE = "API and command line access with personal access tokens is disabled by the"
            + " administrator";

    private final AuthenticationEntryPoint bearer;
    private final ApiSecurityHandlers handlers;

    PersonalTokensDisabledEntryPoint(AuthenticationEntryPoint bearer, ApiSecurityHandlers handlers) {
        this.bearer = bearer;
        this.handlers = handlers;
    }

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException exception) throws IOException, ServletException {
        if (onlyBecauseDisabled(exception)) {
            handlers.writeError(response, HttpStatus.FORBIDDEN, Code.PERSONAL_TOKENS_DISABLED, MESSAGE);
        } else {
            bearer.commence(request, response, exception);
        }
    }

    private static boolean onlyBecauseDisabled(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
            if (cause instanceof JwtValidationException validation) {
                return !validation.getErrors().isEmpty() && validation.getErrors().stream().allMatch(error ->
                        ResourceServerDecoders.PERSONAL_TOKENS_DISABLED.equals(error.getErrorCode()));
            }
        }
        return false;
    }
}
