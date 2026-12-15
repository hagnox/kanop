// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.savedrequest.NullRequestCache;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * Chain for requests authenticated by a signature or a shared secret checked by the service before
 * anything else: stateless, anonymous for Spring Security and without CSRF, since no session cookie
 * is ever honoured on these paths.
 */
public final class SignedRequestChains {

    private SignedRequestChains() {
    }

    public static SecurityFilterChain build(HttpSecurity http, RequestMatcher matcher,
                                            ContentSecurityPolicy contentSecurityPolicy) throws Exception {
        return stateless(http, matcher, contentSecurityPolicy)
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .build();
    }

    // The same stateless base for a chain that authenticates its requests itself (a bearer token, never a cookie).
    static HttpSecurity stateless(HttpSecurity http, RequestMatcher matcher,
                                  ContentSecurityPolicy contentSecurityPolicy) throws Exception {
        return http
                .securityMatcher(matcher)
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .securityContext(context -> context.securityContextRepository(
                        new RequestAttributeSecurityContextRepository()))
                .requestCache(cache -> cache.requestCache(new NullRequestCache()))
                .headers(headers -> SecurityHeaders.apply(headers, contentSecurityPolicy.application()))
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable());
    }
}
