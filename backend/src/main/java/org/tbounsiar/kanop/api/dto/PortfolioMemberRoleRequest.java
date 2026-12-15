// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotNull;
import org.tbounsiar.kanop.api.model.PortfolioRole;

public record PortfolioMemberRoleRequest(@NotNull PortfolioRole role) {
}
