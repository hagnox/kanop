// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.PortfolioMember;
import org.tbounsiar.kanop.api.model.PortfolioRole;

public record PortfolioMemberDto(UserSummaryDto user, PortfolioRole role) {

    public static PortfolioMemberDto of(PortfolioMember member) {
        return new PortfolioMemberDto(UserSummaryDto.of(member.getUser()), member.getRole());
    }
}
