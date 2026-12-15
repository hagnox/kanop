// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;

/** Personal access tokens as they were before they carried a level and projects, and stored rows changed later. */
@RequiredArgsConstructor
public class TokenLimitSteps {

    private final McpSteps mcpSteps;
    private final UserRepository userRepository;
    private final JwtEncoder jwtEncoder;
    private final PublicEndpoints endpoints;
    private final JdbcTemplate jdbc;

    // The row as the migration leaves it, and a token without the level and projects claims.
    @Given("the client uses a personal access token {string} of {string} created before token limits")
    public void legacyToken(String name, String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        Instant expiry = now.plus(30, ChronoUnit.DAYS);
        String jti = UUID.randomUUID().toString();
        jdbc.update("insert into personal_access_token (created_at, updated_at, user_id, jti, name, scopes, expires_at) "
                        + "values (?, ?, ?, ?, ?, 'kanop.mcp kanop.api', ?)",
                Timestamp.from(now), Timestamp.from(now), user.getId(), jti, name, Timestamp.from(expiry));
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(endpoints.issuer())
                .subject(String.valueOf(user.getId()))
                .audience(List.of(endpoints.mcpResource()))
                .id(jti)
                .issuedAt(now)
                .expiresAt(expiry)
                .claim("username", user.getUsername())
                .claim("scope", List.of(PublicEndpoints.MCP_SCOPE, PublicEndpoints.API_SCOPE))
                .claim("token_type", "pat")
                .build();
        mcpSteps.useBearer(jwtEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(SignatureAlgorithm.RS256).build(), claims)).getTokenValue());
    }

    @Given("the personal access token {string} is made read-only in the database")
    public void madeReadOnly(String name) {
        jdbc.update("update personal_access_token set access_level = 'READ' where name = ?", name);
    }

    @Given("the personal access token {string} loses its projects in the database")
    public void losesProjects(String name) {
        jdbc.update("update personal_access_token set projects_limited = false where name = ?", name);
    }
}
