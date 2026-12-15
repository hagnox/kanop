// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.dto.validation.AccountEmail;
import org.tbounsiar.kanop.api.model.ProjectRole;

/** role: PRODUCT_OWNER, or STAKEHOLDER on a private project. */
public record ProjectInvitationRequest(@AccountEmail String email, @NotNull ProjectRole role) {
}
