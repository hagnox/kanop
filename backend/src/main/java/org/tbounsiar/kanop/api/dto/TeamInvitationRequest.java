// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.dto.validation.AccountEmail;
import org.tbounsiar.kanop.api.model.TeamRole;

public record TeamInvitationRequest(@AccountEmail String email, @NotNull TeamRole role) {
}
