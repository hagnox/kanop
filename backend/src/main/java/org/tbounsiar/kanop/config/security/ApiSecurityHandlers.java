// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import static org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter.SPRING_SECURITY_FORM_USERNAME_KEY;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import org.springframework.security.web.savedrequest.RequestCache;
import org.springframework.security.web.savedrequest.SavedRequest;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.ErrorResponse;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.service.AuditTrail;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.SignedInEvent;
import org.tbounsiar.kanop.auth.internal.LoginAttemptService;
import org.tbounsiar.kanop.auth.internal.LoginThrottledException;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Component
@RequiredArgsConstructor
public class ApiSecurityHandlers implements AuthenticationEntryPoint, AccessDeniedHandler,
        AuthenticationSuccessHandler, AuthenticationFailureHandler, LogoutSuccessHandler {

    private final JsonMapper jsonMapper;
    private final RequestCache requestCache;
    private final LoginAttemptService loginAttemptService;
    private final AuditTrail auditTrail;
    private final ApplicationEventPublisher events;

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response,
                         AuthenticationException exception) throws IOException {
        write(response, HttpStatus.UNAUTHORIZED, ErrorResponse.of(Code.UNAUTHENTICATED.name(), "Authentication required"));
    }

    @Override
    public void handle(HttpServletRequest request, HttpServletResponse response,
                       AccessDeniedException exception) throws IOException {
        write(response, HttpStatus.FORBIDDEN, ErrorResponse.of(Code.FORBIDDEN.name(), "Access denied"));
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        if (authentication.getPrincipal() instanceof KanopPrincipal principal) {
            loginAttemptService.recordSuccess(principal.id());
            auditTrail.recordAs(principal, AuditAction.SIGN_IN, AuditOutcome.SUCCESS, "password");
            signedIn(principal);
        }
        SavedRequest saved = requestCache.getRequest(request, response);
        String redirectUrl = saved == null ? null : saved.getRedirectUrl();
        if (saved != null) {
            requestCache.removeRequest(request, response);
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("redirectUrl", redirectUrl);
        write(response, HttpStatus.OK, body);
    }

    // What follows a sign-in (pending invitations) must not turn a valid sign-in into an error.
    private void signedIn(KanopPrincipal principal) {
        try {
            events.publishEvent(new SignedInEvent(principal.id()));
        } catch (RuntimeException exception) {
            log.warn("After sign-in of user id {}: {}", principal.id(), exception.getClass().getSimpleName());
        }
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request, HttpServletResponse response,
                                        AuthenticationException exception) throws IOException {
        // An attempt the throttle refused is not recorded: a flood of them would bury the real events.
        if (!(exception instanceof LoginThrottledException)) {
            auditTrail.recordFailedSignIn(request.getParameter(SPRING_SECURITY_FORM_USERNAME_KEY),
                    "password: " + failure(exception));
        }
        if (exception instanceof LoginThrottledException throttled) {
            response.setHeader(HttpHeaders.RETRY_AFTER, String.valueOf(throttled.getRetryAfter().toSeconds()));
            write(response, HttpStatus.TOO_MANY_REQUESTS, ErrorResponse.of(Code.RATE_LIMITED.name(),
                    "Too many failed sign-ins, try again later"));
        } else if (exception instanceof DisabledException) {
            write(response, HttpStatus.UNAUTHORIZED, ErrorResponse.of(Code.ACCOUNT_DISABLED.name(), "Account disabled"));
        } else {
            write(response, HttpStatus.UNAUTHORIZED, ErrorResponse.of(Code.BAD_CREDENTIALS.name(), "Invalid credentials"));
        }
    }

    @Override
    public void onLogoutSuccess(HttpServletRequest request, HttpServletResponse response,
                                Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof KanopPrincipal principal) {
            auditTrail.recordAs(principal, AuditAction.SIGN_OUT, AuditOutcome.SUCCESS, null);
        }
        response.setStatus(HttpStatus.NO_CONTENT.value());
    }

    private static String failure(AuthenticationException exception) {
        return exception instanceof DisabledException ? Code.ACCOUNT_DISABLED.name() : Code.BAD_CREDENTIALS.name();
    }

    void writeError(HttpServletResponse response, HttpStatus status, Code code, String message) throws IOException {
        write(response, status, ErrorResponse.of(code.name(), message));
    }

    private void write(HttpServletResponse response, HttpStatus status, Object body) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(jsonMapper.writeValueAsString(body));
    }
}
