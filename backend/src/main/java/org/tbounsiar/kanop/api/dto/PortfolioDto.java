// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.PortfolioFramework;
import org.tbounsiar.kanop.api.model.PortfolioRole;

/** role is the caller's own role in the portfolio, null for an administrator who is not a member. */
public record PortfolioDto(Long id, String fkey, String name, String description, PortfolioFramework framework,
                           PortfolioRole role, List<PortfolioProjectDto> projects, Instant createdAt,
                           Instant updatedAt) {

    public static PortfolioDto of(Portfolio portfolio, PortfolioRole role, List<PortfolioProjectDto> projects) {
        return new PortfolioDto(portfolio.getId(), portfolio.getFkey(), portfolio.getName(),
                portfolio.getDescription(), portfolio.getFramework(), role, projects, portfolio.getCreatedAt(),
                portfolio.getUpdatedAt());
    }
}
