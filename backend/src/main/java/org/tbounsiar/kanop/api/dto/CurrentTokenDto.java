// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/**
 * The credential a call is made with and its limits.
 *
 * @param type     PERSONAL_ACCESS_TOKEN, OAUTH or BROWSER_SESSION
 * @param id       the personal access token's id, else null
 * @param name     the personal access token's name, else null
 * @param projects the projects the credential is limited to, or null when it reaches every project of its user
 */
public record CurrentTokenDto(
        String type,
        Long id,
        String name,
        List<String> scopes,
        TokenLevel level,
        List<TeamProjectDto> projects,
        Instant expiresAt) {
}
