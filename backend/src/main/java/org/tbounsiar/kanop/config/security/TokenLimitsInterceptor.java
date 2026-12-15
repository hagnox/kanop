// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.Map;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.tbounsiar.kanop.api.service.ReferenceResolver;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * Applies the limits of a personal access token to every REST handler: a handler not declared
 * {@code @AccessLevel(READ)} is refused to a read-only token, and a project path variable outside the token's
 * projects is answered as not found. Registered after the reference interceptor, so it sees resolved ids.
 */
@Component
public class TokenLimitsInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        TokenLimits limits = TokenLimits.current();
        if (TokenLimits.NONE.equals(limits) || !(handler instanceof HandlerMethod method)) {
            return true;
        }
        if (levelOf(method) != TokenLevel.READ) {
            limits.requireWrite();
        }
        String projectId = projectVariable(request);
        if (projectId != null && ReferenceResolver.isId(projectId)) {
            limits.requireProject(Long.valueOf(projectId));
        }
        return true;
    }

    /** The declared level of a handler, method first, then its controller; null when it declares none. */
    public static TokenLevel levelOf(HandlerMethod method) {
        AccessLevel level = AnnotatedElementUtils.findMergedAnnotation(method.getMethod(), AccessLevel.class);
        if (level == null) {
            level = AnnotatedElementUtils.findMergedAnnotation(method.getBeanType(), AccessLevel.class);
        }
        return level == null ? null : level.value();
    }

    private static String projectVariable(HttpServletRequest request) {
        @SuppressWarnings("unchecked")
        Map<String, String> variables =
                (Map<String, String>) request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (variables == null) {
            return null;
        }
        if (variables.containsKey("projectId")) {
            return variables.get("projectId");
        }
        return pattern != null && pattern.toString().contains("/projects/{id}") ? variables.get("id") : null;
    }
}
