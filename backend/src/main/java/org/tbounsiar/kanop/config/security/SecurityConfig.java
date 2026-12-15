// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Arrays;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.oauth2.server.resource.web.access.BearerTokenAccessDeniedHandler;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.saml2.provider.service.authentication.OpenSaml5AuthenticationProvider;
import org.springframework.security.saml2.provider.service.registration.RelyingPartyRegistrationRepository;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.context.DelegatingSecurityContextRepository;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextHolderFilter;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.header.HeaderWriterFilter;
import org.springframework.security.web.savedrequest.NullRequestCache;
import org.springframework.security.web.savedrequest.RequestCache;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.session.ConcurrentSessionFilter;
import org.springframework.security.web.session.SessionInformationExpiredStrategy;
import org.springframework.security.web.util.matcher.AndRequestMatcher;
import org.springframework.security.web.util.matcher.AnyRequestMatcher;
import org.springframework.security.web.util.matcher.DispatcherTypeRequestMatcher;
import org.springframework.security.web.util.matcher.MediaTypeRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import org.tbounsiar.kanop.api.service.ProgrammaticAccess;
import org.tbounsiar.kanop.auth.external.SsoAuthenticationHandlers;
import org.tbounsiar.kanop.auth.oidc.KanopOidcUserService;
import org.tbounsiar.kanop.auth.saml2.KanopSaml2ResponseConverter;
import org.tbounsiar.kanop.auth.token.KanopJwtAuthenticationConverter;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;
import org.tbounsiar.kanop.auth.token.ResourceServerDecoders;

@Configuration
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final ApiSecurityHandlers handlers;
    private final KanopJwtAuthenticationConverter jwtConverter;
    private final ResourceServerDecoders decoders;
    private final PublicEndpoints endpoints;
    private final SsoAuthenticationHandlers ssoHandlers;
    private final KanopOidcUserService oidcUserService;
    private final KanopSaml2ResponseConverter saml2ResponseConverter;
    private final SessionRegistry sessionRegistry;
    private final ContentSecurityPolicy contentSecurityPolicy;
    private final ProgrammaticAccess programmaticAccess;
    private final RegisteredClientRepository registeredClients;
    private final OAuth2AuthorizationService authorizations;

    @Bean
    @Order(1)
    SecurityFilterChain authorizationServerFilterChain(HttpSecurity http, RequestCache requestCache) throws Exception {
        http
                .oauth2AuthorizationServer(server -> {
                    http.securityMatcher(server.getEndpointsMatcher());
                    server.oidc(Customizer.withDefaults())
                            .authorizationEndpoint(endpoint -> endpoint.consentPage(PublicEndpoints.CONSENT_PAGE));
                })
                .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
                .oauth2ResourceServer(resource -> resource.jwt(Customizer.withDefaults()))
                .requestCache(cache -> cache.requestCache(requestCache))
                .headers(headers -> SecurityHeaders.apply(headers, contentSecurityPolicy.application()))
                .addFilterAfter(new ConsentAnswerFilter(), SecurityContextHolderFilter.class)
                .addFilterAfter(new McpServerSwitchFilter(programmaticAccess, handlers, this::namesMcpClient),
                        HeaderWriterFilter.class)
                .exceptionHandling(exceptions -> exceptions.defaultAuthenticationEntryPointFor(
                        new LoginUrlAuthenticationEntryPoint("/login"),
                        new MediaTypeRequestMatcher(MediaType.TEXT_HTML)))
                // A session ended through the registry (disabled user, password change or reset) would otherwise
                // still obtain authorization codes here. It must run before the authorization endpoint filter,
                // which sits ahead of the place sessionManagement() gives its own filter.
                .addFilterAfter(new ConcurrentSessionFilter(sessionRegistry, CONTINUE_ANONYMOUSLY),
                        SecurityContextHolderFilter.class);
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain mcpFilterChain(HttpSecurity http) throws Exception {
        BearerTokenAuthenticationEntryPoint entryPoint = new BearerTokenAuthenticationEntryPoint();
        entryPoint.setResourceMetadataParameterResolver(request -> endpoints.resourceMetadataUrl());
        http
                .addFilterAfter(new McpServerSwitchFilter(programmaticAccess, handlers, request -> true),
                        HeaderWriterFilter.class)
                .securityMatcher(PublicEndpoints.MCP_PATH, PublicEndpoints.MCP_PATH + "/**",
                        PublicEndpoints.METADATA_PATH, PublicEndpoints.METADATA_PATH + "/**")
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(PublicEndpoints.METADATA_PATH, PublicEndpoints.METADATA_PATH + "/**")
                        .permitAll()
                        .anyRequest().hasAuthority("SCOPE_" + PublicEndpoints.MCP_SCOPE))
                .oauth2ResourceServer(resource -> resource
                        .authenticationEntryPoint(new PersonalTokensDisabledEntryPoint(entryPoint, handlers))
                        .accessDeniedHandler(new BearerTokenAccessDeniedHandler())
                        .jwt(jwt -> jwt.decoder(decoders.forMcp()).jwtAuthenticationConverter(jwtConverter))
                        .protectedResourceMetadata(metadata -> metadata.protectedResourceMetadataCustomizer(builder ->
                                builder.resource(endpoints.mcpResource())
                                        .authorizationServer(endpoints.issuer())
                                        .scope(PublicEndpoints.MCP_SCOPE)
                                        .bearerMethods(methods -> {
                                            methods.clear();
                                            methods.add("header");
                                        })
                                        .tlsClientCertificateBoundAccessTokens(false)
                                        .resourceName("Kanop MCP server"))))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(headers -> SecurityHeaders.apply(headers, contentSecurityPolicy.application()))
                .csrf(csrf -> csrf.disable());
        return http.build();
    }

    // Order 3: signed-request chains, forge webhooks (/api/v1/scm/webhooks) and, when scripting is
    // enabled, signed script endpoints (/api/v1/ext). Their paths never overlap.
    @Bean
    @Order(4)
    SecurityFilterChain applicationFilterChain(HttpSecurity http,
                                               ObjectProvider<ClientRegistrationRepository> oidcRegistrations,
                                               ObjectProvider<RelyingPartyRegistrationRepository> saml2Registrations,
                                               @Value("${server.servlet.session.cookie.secure}") boolean secureCookies)
            throws Exception {
        if (oidcRegistrations.getIfAvailable() != null) {
            http.oauth2Login(login -> login
                    .loginPage("/login")
                    .successHandler(ssoHandlers)
                    .failureHandler(ssoHandlers)
                    .userInfoEndpoint(userInfo -> userInfo.oidcUserService(oidcUserService)));
        }
        if (saml2Registrations.getIfAvailable() != null) {
            OpenSaml5AuthenticationProvider provider = new OpenSaml5AuthenticationProvider();
            provider.setResponseAuthenticationConverter(saml2ResponseConverter);
            http.saml2Login(login -> login
                            .loginPage("/login")
                            .authenticationManager(new ProviderManager(provider))
                            .successHandler(ssoHandlers)
                            .failureHandler(ssoHandlers))
                    .saml2Metadata(Customizer.withDefaults());
        }
        http
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/auth/config").permitAll()
                        // The login page shows the branding before anyone signs in.
                        .requestMatchers(HttpMethod.GET, "/api/v1/branding", "/api/v1/branding/assets/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/register", "/api/v1/auth/login",
                                "/api/v1/auth/logout", "/api/v1/auth/password-reset/request",
                                "/api/v1/auth/password-reset/confirm", "/api/v1/auth/registration/resend",
                                "/api/v1/auth/registration/confirm", "/api/v1/auth/email-change/confirm",
                                "/api/v1/auth/invitation").permitAll()
                        .requestMatchers(EVENT_STREAM_ASYNC_DISPATCH).permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .requestMatchers("/actuator/**", "/mcp/**", "/oauth2/**").denyAll()
                        .requestMatchers(HttpMethod.GET, "/**").permitAll()
                        .anyRequest().denyAll())
                .csrf(csrf -> csrf
                        .csrfTokenRepository(BrowserCsrf.tokenRepository())
                        .csrfTokenRequestHandler(BrowserCsrf.requestHandler()))
                .addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
                .headers(headers -> {
                    SecurityHeaders.apply(headers, contentSecurityPolicy.application());
                    strictTransportSecurity(headers, secureCookies);
                })
                .securityContext(context -> context.securityContextRepository(applicationContextRepository()))
                .requestCache(cache -> cache.requestCache(new NullRequestCache()))
                // The request of an expired session goes on anonymously: 401 on the API, the SPA for pages.
                .sessionManagement(session -> session
                        .maximumSessions(-1)
                        .sessionRegistry(sessionRegistry)
                        .expiredSessionStrategy(CONTINUE_ANONYMOUSLY))
                .formLogin(form -> form
                        .loginPage("/login")
                        .loginProcessingUrl("/api/v1/auth/login")
                        .successHandler(handlers)
                        .failureHandler(handlers)
                        .permitAll())
                .logout(logout -> logout
                        .logoutUrl("/api/v1/auth/logout")
                        .logoutSuccessHandler(handlers)
                        .deleteCookies("JSESSIONID"))
                .oauth2ResourceServer(resource -> resource
                        .authenticationEntryPoint(new PersonalTokensDisabledEntryPoint(
                                new BearerTokenAuthenticationEntryPoint(), handlers))
                        .bearerTokenResolver(SecurityConfig::resolveBearerToken)
                        .jwt(jwt -> jwt.decoder(decoders.forApi()).jwtAuthenticationConverter(jwtConverter)))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(handlers)
                        .accessDeniedHandler(handlers));
        return http.build();
    }

    // Authorization requests, consent answers and code exchanges name their client; a bearer call (userinfo,
    // client registration) is made with a token of an authorization that names it.
    private boolean namesMcpClient(HttpServletRequest request) {
        // Both are checked: a client_id naming another client must not let an MCP client's token through.
        String clientId = request.getParameter("client_id");
        if (clientId != null && programmaticAccess.servesMcp(registeredClients.findByClientId(clientId))) {
            return true;
        }
        String token = bearerToken(request);
        OAuth2Authorization authorization = token == null ? null
                : authorizations.findByToken(token, OAuth2TokenType.ACCESS_TOKEN);
        return authorization != null
                && programmaticAccess.servesMcp(registeredClients.findById(authorization.getRegisteredClientId()));
    }

    // A malformed header is left to the resource server of the chain, which answers it.
    private static String bearerToken(HttpServletRequest request) {
        try {
            return BEARER_RESOLVER.resolve(request);
        } catch (OAuth2AuthenticationException malformed) {
            return null;
        }
    }

    // Behind a TLS-terminating proxy whose forwarded headers are not read, every request looks like plain http,
    // which alone would leave the responses without HSTS. A browser ignores HSTS received over plain http
    // (RFC 6797, 8.1), so sending it always is harmless on a local instance.
    private static void strictTransportSecurity(HeadersConfigurer<HttpSecurity> headers, boolean secureCookies) {
        if (secureCookies) {
            headers.httpStrictTransportSecurity(hsts -> hsts.requestMatcher(AnyRequestMatcher.INSTANCE));
        }
    }

    private static final SessionInformationExpiredStrategy CONTINUE_ANONYMOUSLY = event ->
            event.getFilterChain().doFilter(event.getRequest(), event.getResponse());

    // The ASYNC dispatch that closes an event stream reruns the filters after the response is committed: a
    // bearer token is not re-read on it and an expired session is anonymous, so authorizing it again would only
    // fail on a committed response. The stream request itself (REQUEST dispatch) stays authenticated.
    private static final RequestMatcher EVENT_STREAM_ASYNC_DISPATCH = new AndRequestMatcher(
            new DispatcherTypeRequestMatcher(DispatcherType.ASYNC),
            PathPatternRequestMatcher.withDefaults().matcher("/api/v1/events"));

    // With maximumSessions, the session management filter looks for the context in the session only to tell
    // whether a login happened during the request. A bearer call (context kept in a request attribute) looked
    // like one: the filter opened a session holding the token's authentication, which outlived the token and its
    // revocation. Form, OIDC and SAML2 logins open their session in their own filter.
    private static SecurityContextRepository applicationContextRepository() {
        HttpSessionSecurityContextRepository session = new HttpSessionSecurityContextRepository();
        session.setDisableUrlRewriting(true);
        return new DelegatingSecurityContextRepository(session, new RequestAttributeSecurityContextRepository());
    }

    private static final DefaultBearerTokenResolver BEARER_RESOLVER = new DefaultBearerTokenResolver();
    // Matched like the chains and the login filter match them: decoded and relative to the context path, so no
    // spelling (%6cogin) reaches the form login with the CSRF check skipped.
    private static final RequestMatcher API_PATHS = PathPatternRequestMatcher.withDefaults().matcher("/api/**");
    private static final RequestMatcher CSRF_ENFORCED_PATHS = new OrRequestMatcher(Stream.of(
                    "/api/v1/auth/login", "/api/v1/auth/logout", "/api/v1/auth/register")
            .map(path -> (RequestMatcher) PathPatternRequestMatcher.withDefaults().matcher(path))
            .toList());

    // The resource server disables CSRF for every request this resolver yields a token for,
    // so the token is only honoured on stateless API calls.
    private static String resolveBearerToken(HttpServletRequest request) {
        return isStatelessBearerRequest(request) ? BEARER_RESOLVER.resolve(request) : null;
    }

    private static boolean isStatelessBearerRequest(HttpServletRequest request) {
        if (!API_PATHS.matches(request) || CSRF_ENFORCED_PATHS.matches(request)) {
            return false;
        }
        String header = request.getHeader("Authorization");
        if (header == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            return false;
        }
        Cookie[] cookies = request.getCookies();
        return cookies == null || Arrays.stream(cookies).noneMatch(cookie -> "JSESSIONID".equals(cookie.getName()));
    }

    private static final class CsrfCookieFilter extends OncePerRequestFilter {

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                        FilterChain filterChain) throws ServletException, IOException {
            CsrfToken token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
            if (token != null) {
                token.getToken();
            }
            filterChain.doFilter(request, response);
        }
    }
}
