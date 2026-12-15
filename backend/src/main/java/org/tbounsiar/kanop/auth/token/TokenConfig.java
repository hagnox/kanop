// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import java.io.InputStream;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.DefaultResourceLoader;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.server.authorization.InMemoryOAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.authorization.client.InMemoryRegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.AuthorizationServerSettings;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;
import org.springframework.security.oauth2.server.authorization.token.JwtEncodingContext;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenCustomizer;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.config.KanopProperties;

@Slf4j
@Configuration
public class TokenConfig {

    @Bean
    JWKSource<SecurityContext> jwkSource(KanopProperties properties) throws Exception {
        KanopProperties.Token token = properties.auth().token();
        if (isBlank(token.keystore()) && !token.allowGeneratedKey()) {
            throw new IllegalStateException(
                    "kanop.auth.token.keystore must be set when kanop.auth.token.allow-generated-key is false");
        }
        RSAKey rsaKey = isBlank(token.keystore()) ? generateKey() : loadKey(token);
        return new ImmutableJWKSet<>(new JWKSet(rsaKey));
    }

    @Bean
    JwtDecoder jwtDecoder(JWKSource<SecurityContext> jwkSource) {
        return NimbusJwtDecoder.withJwkSource(jwkSource).build();
    }

    @Bean
    JwtEncoder jwtEncoder(JWKSource<SecurityContext> jwkSource) {
        return new NimbusJwtEncoder(jwkSource);
    }

    // Without a configured issuer the server would take it from each request's Host, which a client chooses.
    @Bean
    AuthorizationServerSettings authorizationServerSettings(PublicEndpoints endpoints) {
        return AuthorizationServerSettings.builder().issuer(endpoints.issuer()).build();
    }

    // A bean, so that the consent page reads the consents the authorization server keeps (in memory, as before).
    @Bean
    OAuth2AuthorizationConsentService authorizationConsentService() {
        return new InMemoryOAuth2AuthorizationConsentService();
    }

    @Bean
    RegisteredClientRepository registeredClientRepository(KanopProperties properties) {
        KanopProperties.Token token = properties.auth().token();
        List<KanopProperties.Client> clients = properties.auth().clients() == null
                ? List.of() : properties.auth().clients();
        List<RegisteredClient> registered = clients.stream().map(client -> {
            RegisteredClient.Builder builder = RegisteredClient.withId(UUID.randomUUID().toString())
                    .clientId(client.clientId())
                    .clientName(client.clientId())
                    .clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
                    .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                    .authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN)
                    .clientSettings(ClientSettings.builder()
                            .requireProofKey(true)
                            .requireAuthorizationConsent(true)
                            .build())
                    .tokenSettings(tokenSettings(token.accessTokenTtl(), token.refreshTokenTtl()));
            client.redirectUris().forEach(builder::redirectUri);
            client.scopes().forEach(builder::scope);
            return builder.build();
        }).toList();
        if (registered.isEmpty()) {
            log.warn("No OAuth2 client configured under kanop.auth.clients: the authorization server accepts no client");
            return new EmptyRegisteredClientRepository();
        }
        return new InMemoryRegisteredClientRepository(registered);
    }

    static TokenSettings tokenSettings(Duration accessTokenTtl, Duration refreshTokenTtl) {
        return TokenSettings.builder()
                .accessTokenTimeToLive(accessTokenTtl)
                .refreshTokenTimeToLive(refreshTokenTtl)
                .reuseRefreshTokens(false)
                .build();
    }

    @Bean
    OAuth2TokenCustomizer<JwtEncodingContext> subjectCustomizer(PublicEndpoints endpoints) {
        return context -> {
            if (OAuth2TokenType.ACCESS_TOKEN.equals(context.getTokenType())) {
                List<String> audience = resourcesGranted(context.getAuthorizedScopes(), endpoints);
                if (!audience.isEmpty()) {
                    context.getClaims().audience(audience);
                }
            }
            Authentication principal = context.getPrincipal();
            if (principal != null && principal.getPrincipal() instanceof KanopPrincipal kanopPrincipal) {
                context.getClaims()
                        .subject(String.valueOf(kanopPrincipal.id()))
                        .claim("username", kanopPrincipal.getUsername());
            }
        };
    }

    private static List<String> resourcesGranted(Set<String> scopes, PublicEndpoints endpoints) {
        List<String> resources = new ArrayList<>();
        if (scopes.contains(PublicEndpoints.MCP_SCOPE)) {
            resources.add(endpoints.mcpResource());
        }
        if (scopes.contains(PublicEndpoints.API_SCOPE)) {
            resources.add(endpoints.apiResource());
        }
        return resources;
    }

    private static RSAKey generateKey() throws Exception {
        log.warn("kanop.auth.token.keystore is not set: using an in-memory signing key, tokens become invalid at restart");
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair pair = generator.generateKeyPair();
        return new RSAKey.Builder((RSAPublicKey) pair.getPublic())
                .privateKey((RSAPrivateKey) pair.getPrivate())
                .keyID(UUID.randomUUID().toString())
                .build();
    }

    private static RSAKey loadKey(KanopProperties.Token token) throws Exception {
        char[] password = isBlank(token.keystorePassword()) ? new char[0] : token.keystorePassword().toCharArray();
        KeyStore keyStore = KeyStore.getInstance("PKCS12");
        try (InputStream in = new DefaultResourceLoader().getResource(token.keystore()).getInputStream()) {
            keyStore.load(in, password);
        }
        PrivateKey privateKey = (PrivateKey) keyStore.getKey(token.keyAlias(), password);
        Certificate certificate = keyStore.getCertificate(token.keyAlias());
        if (privateKey == null || certificate == null) {
            throw new IllegalStateException("Alias '" + token.keyAlias() + "' not found in the configured keystore");
        }
        return new RSAKey.Builder((RSAPublicKey) certificate.getPublicKey())
                .privateKey(privateKey)
                .keyID(token.keyAlias())
                .build();
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static final class EmptyRegisteredClientRepository implements RegisteredClientRepository {

        @Override
        public void save(RegisteredClient registeredClient) {
            throw new UnsupportedOperationException();
        }

        @Override
        public RegisteredClient findById(String id) {
            return null;
        }

        @Override
        public RegisteredClient findByClientId(String clientId) {
            return null;
        }
    }
}
