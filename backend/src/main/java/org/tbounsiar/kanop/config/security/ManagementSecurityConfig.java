// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import org.springframework.boot.actuate.autoconfigure.web.server.ConditionalOnManagementPort;
import org.springframework.boot.actuate.autoconfigure.web.server.ManagementPortType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.savedrequest.NullRequestCache;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.AndRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.tbounsiar.kanop.config.management.ManagementServer;

/**
 * Spring Boot runs the main security filter chains on the management server too. That server serves health and
 * Prometheus metrics without authentication, for the monitoring network only, and nothing else; the main port
 * answers 404 for the metrics, whoever asks. Unknown paths answer 404 on both, never an authentication prompt.
 */
@Configuration
public class ManagementSecurityConfig {

    @Bean
    @Order(-1)
    @ConditionalOnManagementPort(ManagementPortType.DIFFERENT)
    SecurityFilterChain managementServerFilterChain(HttpSecurity http) throws Exception {
        notFoundUnlessPermitted(http, ManagementServer.requests())
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, ManagementServer.HEALTH, ManagementServer.HEALTH + "/**",
                                ManagementServer.PROMETHEUS).permitAll()
                        .anyRequest().denyAll());
        return http.build();
    }

    @Bean
    @Order(0)
    SecurityFilterChain metricsOnMainServerFilterChain(HttpSecurity http) throws Exception {
        RequestMatcher metrics = PathPatternRequestMatcher.withDefaults().matcher(ManagementServer.PROMETHEUS);
        notFoundUnlessPermitted(http,
                new AndRequestMatcher(metrics, new NegatedRequestMatcher(ManagementServer.requests())))
                .authorizeHttpRequests(auth -> auth.anyRequest().denyAll());
        return http.build();
    }

    // Stateless and anonymous: a session cookie sent by a browser is never read here.
    private static HttpSecurity notFoundUnlessPermitted(HttpSecurity http, RequestMatcher matcher) throws Exception {
        return http
                .securityMatcher(matcher)
                .csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .securityContext(context -> context.securityContextRepository(
                        new RequestAttributeSecurityContextRepository()))
                .requestCache(cache -> cache.requestCache(new NullRequestCache()))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.NOT_FOUND))
                        .accessDeniedHandler((request, response, denied) ->
                                response.setStatus(HttpStatus.NOT_FOUND.value())))
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable());
    }
}
