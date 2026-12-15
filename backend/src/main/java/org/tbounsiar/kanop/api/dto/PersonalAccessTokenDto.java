// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import org.tbounsiar.kanop.api.model.PersonalAccessToken;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/** @param projects the projects the token is limited to, or null when it reaches every project of its owner */
public record PersonalAccessTokenDto(
        Long id,
        String name,
        List<String> scopes,
        Instant createdAt,
        Instant expiresAt,
        Instant lastUsedAt,
        boolean revoked,
        TokenLevel level,
        List<TeamProjectDto> projects) {

    public static PersonalAccessTokenDto of(PersonalAccessToken token, List<TeamProjectDto> projects) {
        return new PersonalAccessTokenDto(token.getId(), token.getName(), scopesOf(token), token.getCreatedAt(),
                token.getExpiresAt(), token.getLastUsedAt(), token.getRevokedAt() != null, token.getLevel(),
                token.isProjectsLimited() ? projects : null);
    }

    static List<String> scopesOf(PersonalAccessToken token) {
        return Arrays.asList(token.getScopes().split(" "));
    }
}
