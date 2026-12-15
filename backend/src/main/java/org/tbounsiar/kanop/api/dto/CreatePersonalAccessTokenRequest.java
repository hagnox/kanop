// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/**
 * @param level      READ or WRITE, WRITE when omitted
 * @param projectIds the only projects the token may reach; omitted or empty means every project of its owner
 */
public record CreatePersonalAccessTokenRequest(
        @NotBlank @Size(max = 100) String name,
        @Min(1) Integer expiresInDays,
        @Size(max = 3) List<@NotNull String> scopes,
        TokenLevel level,
        @Size(max = 100) List<@NotNull Long> projectIds) {
}
