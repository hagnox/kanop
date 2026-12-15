// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.authorization.AuthorityAuthorizationManager;
import org.springframework.security.authorization.AuthorizationManagers;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.tbounsiar.kanop.api.dto.ScimError;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.auth.token.KanopJwtAuthenticationConverter;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;
import org.tbounsiar.kanop.auth.token.ResourceServerDecoders;
import tools.jackson.databind.json.JsonMapper;

// Directory provisioning: an identity provider calls with an administrator's personal access token holding the
// kanop.scim scope, never with a cookie, so the chain is stateless and without CSRF. The owner is loaded on every
// request, so a token stops working as soon as its owner loses the administrator right. Refusals are written in
// the SCIM error format, which identity providers show in their provisioning logs.
@Configuration
@RequiredArgsConstructor
public class ScimSecurityConfig {

    private static final String SCOPE_AUTHORITY = "SCOPE_" + PublicEndpoints.SCIM_SCOPE;
    private static final String ADMIN_AUTHORITY = "ROLE_ADMIN";

    private final ResourceServerDecoders decoders;
    private final KanopJwtAuthenticationConverter jwtConverter;
    private final JsonMapper jsonMapper;

    // Order 3 like the signed-request chains: /scim/v2 overlaps none of their paths.
    @Bean
    @Order(3)
    SecurityFilterChain scimFilterChain(HttpSecurity http, ContentSecurityPolicy contentSecurityPolicy)
            throws Exception {
        AccessDeniedHandler denied = accessDenied();
        return SignedRequestChains.stateless(http,
                        PathPatternRequestMatcher.withDefaults().matcher(ScimSchemas.PATH + "/**"),
                        contentSecurityPolicy)
                .authorizeHttpRequests(auth -> auth.anyRequest().access(AuthorizationManagers.allOf(
                        AuthorityAuthorizationManager.hasAuthority(SCOPE_AUTHORITY),
                        AuthorityAuthorizationManager.hasAuthority(ADMIN_AUTHORITY))))
                .oauth2ResourceServer(resource -> resource
                        .authenticationEntryPoint(entryPoint())
                        .accessDeniedHandler(denied)
                        .jwt(jwt -> jwt.decoder(decoders.forScim()).jwtAuthenticationConverter(jwtConverter)))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(entryPoint())
                        .accessDeniedHandler(denied))
                .build();
    }

    // The bearer entry point writes WWW-Authenticate (RFC 6750); the body says the same in SCIM terms.
    private AuthenticationEntryPoint entryPoint() {
        BearerTokenAuthenticationEntryPoint bearer = new BearerTokenAuthenticationEntryPoint();
        return (request, response, exception) -> {
            bearer.commence(request, response, exception);
            write(response, HttpStatus.UNAUTHORIZED, unauthorized(exception));
        };
    }

    private AccessDeniedHandler accessDenied() {
        BearerTokenAccessDeniedHandler bearer = new BearerTokenAccessDeniedHandler();
        return (request, response, exception) -> {
            bearer.handle(request, response, exception);
            write(response, HttpStatus.FORBIDDEN, forbidden());
        };
    }

    private static String unauthorized(AuthenticationException exception) {
        return exception instanceof InvalidBearerTokenException
                ? "The bearer token is not valid, expired or revoked, or its owner is disabled"
                : "A personal access token with the " + PublicEndpoints.SCIM_SCOPE + " scope is required";
    }

    // Checked in the order of the rule, so the detail names the first condition that failed.
    private String forbidden() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (!holds(authentication, SCOPE_AUTHORITY)) {
            return "The token does not grant the " + PublicEndpoints.SCIM_SCOPE + " scope";
        }
        if (!holds(authentication, ADMIN_AUTHORITY)) {
            return "The owner of the token is not an administrator";
        }
        return "Access denied";
    }

    private static boolean holds(Authentication authentication, String authority) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(granted -> authority.equals(granted.getAuthority()));
    }

    private void write(HttpServletResponse response, HttpStatus status, String detail) throws IOException {
        response.setStatus(status.value());
        response.setContentType(ScimSchemas.MEDIA_TYPE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write(jsonMapper.writeValueAsString(ScimError.of(status.value(), null, detail)));
    }
}
