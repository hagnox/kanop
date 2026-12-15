// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import java.util.List;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.service.PersonalAccessTokenService;
import org.tbounsiar.kanop.api.service.ProgrammaticAccess;

/** Decoders of the bearer tokens accepted by Kanop's resources: signed by Kanop, under its issuer, for that resource. */
@Component
@RequiredArgsConstructor
public class ResourceServerDecoders {

    /** Error of a valid token refused only because the administrator turned personal access tokens off. */
    public static final String PERSONAL_TOKENS_DISABLED = "personal_tokens_disabled";

    private final JWKSource<SecurityContext> jwkSource;
    private final PublicEndpoints endpoints;
    private final ProgrammaticAccess access;

    // The MCP chain checks the scope itself, to answer 403 insufficient_scope.
    // OAuth access tokens are not personal tokens: the MCP server switch alone decides for them.
    public JwtDecoder forMcp() {
        return decoder(new DelegatingOAuth2TokenValidator<>(audienceAmong(endpoints.mcpResource()),
                personalTokensAllowed(PersonalAccessTokenService.TOKEN_TYPE::equals)));
    }

    // Personal access tokens carry the MCP resource as audience whatever their scopes, so the scope alone tells
    // whether such a token grants the API. ID tokens (audience = client id, no scope) never pass. With personal
    // tokens off, the API takes no bearer token at all (an OAuth client granted kanop.api included): the web
    // application keeps its session.
    public JwtDecoder forApi() {
        return decoder(new DelegatingOAuth2TokenValidator<>(
                audienceAmong(endpoints.apiResource(), endpoints.mcpResource()),
                grants(PublicEndpoints.API_SCOPE),
                personalTokensAllowed(tokenType -> true)));
    }

    // Personal access tokens only, with the MCP resource they always have as audience: an OAuth client configured
    // with the SCIM scope still gets no SCIM access. The SCIM chain checks the scope itself, to answer 403.
    public JwtDecoder forScim() {
        return decoder(new DelegatingOAuth2TokenValidator<>(audienceAmong(endpoints.mcpResource()),
                new JwtClaimValidator<String>(PersonalAccessTokenService.TOKEN_TYPE_CLAIM,
                        PersonalAccessTokenService.TOKEN_TYPE::equals)));
    }

    private JwtDecoder decoder(OAuth2TokenValidator<Jwt> resourceRule) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSource(jwkSource).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(endpoints.issuer()), resourceRule));
        return decoder;
    }

    private static OAuth2TokenValidator<Jwt> audienceAmong(String... resources) {
        List<String> accepted = List.of(resources);
        return new JwtClaimValidator<List<String>>(JwtClaimNames.AUD,
                audience -> audience != null && audience.stream().anyMatch(accepted::contains));
    }

    // Checked after the signature, so only a token Kanop issued learns that the switch is off. The SCIM chain has
    // no such rule: provisioning is a feature of its own.
    private OAuth2TokenValidator<Jwt> personalTokensAllowed(Predicate<String> concernedTokenType) {
        OAuth2Error disabled = new OAuth2Error(PERSONAL_TOKENS_DISABLED,
                "Personal access tokens are disabled by the administrator", null);
        return jwt -> !concernedTokenType.test(jwt.getClaimAsString(PersonalAccessTokenService.TOKEN_TYPE_CLAIM))
                || access.isOn(ProgrammaticAccessSwitch.PERSONAL_TOKENS)
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(disabled);
    }

    private static OAuth2TokenValidator<Jwt> grants(String scope) {
        JwtGrantedAuthoritiesConverter scopes = new JwtGrantedAuthoritiesConverter();
        String authority = "SCOPE_" + scope;
        OAuth2Error missing = new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, "The token does not grant " + scope, null);
        return jwt -> scopes.convert(jwt).stream().anyMatch(granted -> authority.equals(granted.getAuthority()))
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(missing);
    }
}
