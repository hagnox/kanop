// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.endpoint;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.tbounsiar.kanop.config.security.ContentSecurityPolicy;
import org.tbounsiar.kanop.config.security.SignedRequestChains;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;

// Chain for endpoints authenticated by a signature or a shared secret: stateless, anonymous for
// Spring Security (the service verifies the signature before the script) and without CSRF, since
// no cookie is ever honoured here. Endpoints with kanop auth are left to the application chain,
// which keeps its session, CSRF and bearer token rules.
@Configuration
@ConditionalOnScripting
public class EndpointSecurityConfig {

    @Bean
    @Order(3)
    SecurityFilterChain scriptEndpointFilterChain(HttpSecurity http, ScriptRegistry registry,
                                                  ContentSecurityPolicy contentSecurityPolicy) throws Exception {
        RequestMatcher signed = request -> isSigned(request, registry);
        return SignedRequestChains.build(http, signed, contentSecurityPolicy);
    }

    private static boolean isSigned(HttpServletRequest request, ScriptRegistry registry) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (!path.startsWith(EndpointDefinition.PREFIX)) {
            return false;
        }
        return registry.snapshot().endpoint(path)
                .map(match -> !(match.endpoint().auth() instanceof EndpointDefinition.KanopAuth))
                .orElse(false);
    }
}
