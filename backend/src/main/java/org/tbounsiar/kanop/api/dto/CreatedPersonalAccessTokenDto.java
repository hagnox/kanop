// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.auth.token.TokenLevel;

public record CreatedPersonalAccessTokenDto(
        Long id,
        String name,
        List<String> scopes,
        Instant createdAt,
        Instant expiresAt,
        Instant lastUsedAt,
        boolean revoked,
        TokenLevel level,
        List<TeamProjectDto> projects,
        String token) {

    @Override
    public String toString() {
        return "CreatedPersonalAccessTokenDto[id=" + id + ", name=" + name + ", token=***]";
    }

    public static CreatedPersonalAccessTokenDto of(PersonalAccessTokenDto dto, String token) {
        return new CreatedPersonalAccessTokenDto(dto.id(), dto.name(), dto.scopes(), dto.createdAt(),
                dto.expiresAt(), dto.lastUsedAt(), dto.revoked(), dto.level(), dto.projects(), token);
    }
}
