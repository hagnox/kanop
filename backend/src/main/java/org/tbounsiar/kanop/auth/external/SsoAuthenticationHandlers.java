// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.savedrequest.RequestCache;
import org.springframework.security.web.savedrequest.SavedRequest;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.service.AuditTrail;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.external.SsoAuthenticationException.Reason;
import org.tbounsiar.kanop.auth.internal.LoginAttemptService;

@Component
@RequiredArgsConstructor
public class SsoAuthenticationHandlers implements AuthenticationSuccessHandler, AuthenticationFailureHandler {

    static final String DEFAULT_SUCCESS_PATH = "/projects";
    static final String LINK_PATH = "/settings/security";
    static final String LOGIN_PATH = "/login";

    private final RequestCache requestCache;
    private final LoginAttemptService loginAttemptService;
    private final AuditTrail auditTrail;

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        boolean linked = request.getAttribute(LinkIntent.LINKED_REQUEST_ATTRIBUTE) != null;
        if (authentication.getPrincipal() instanceof KanopPrincipal principal) {
            loginAttemptService.recordSuccess(principal.id());
            if (!linked) {
                auditTrail.recordAs(principal, AuditAction.SIGN_IN, AuditOutcome.SUCCESS, "sso");
            }
        }
        if (linked) {
            redirect(request, response, LINK_PATH + "?linked=1");
            return;
        }
        SavedRequest saved = requestCache.getRequest(request, response);
        if (saved != null) {
            requestCache.removeRequest(request, response);
            response.sendRedirect(saved.getRedirectUrl());
            return;
        }
        redirect(request, response, DEFAULT_SUCCESS_PATH);
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request, HttpServletResponse response,
                                        AuthenticationException exception) throws IOException {
        Reason reason = Reason.INVALID;
        boolean linking = false;
        if (exception instanceof SsoAuthenticationException sso) {
            reason = sso.getReason();
            linking = sso.isLinking();
        } else if (exception instanceof DisabledException) {
            reason = Reason.ACCOUNT_DISABLED;
        }
        if (!linking) {
            auditTrail.recordFailedSignIn(null, "sso: " + reason.name());
        }
        redirect(request, response, (linking ? LINK_PATH : LOGIN_PATH) + "?error=" + reason.errorCode());
    }

    private void redirect(HttpServletRequest request, HttpServletResponse response, String path)
            throws IOException {
        response.sendRedirect(request.getContextPath() + path);
    }
}
