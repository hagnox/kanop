// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.PortfolioMember;
import org.tbounsiar.kanop.api.model.PortfolioRole;
import org.tbounsiar.kanop.api.repository.PortfolioMemberRepository;
import org.tbounsiar.kanop.api.repository.PortfolioRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/** Portfolio access rules (legacy PortfolioController): members read, business owners write, admin passes. */
@Component("portfolioSecurity")
@RequiredArgsConstructor
public class PortfolioSecurity {

    private final PortfolioRepository portfolioRepository;
    private final PortfolioMemberRepository memberRepository;

    // A portfolio spans projects, so a token limited to some projects never reaches one. Anyone who is not a
    // member gets 404, so ids cannot be probed.
    public boolean visible(Long portfolioId) {
        TokenLimits.current().requireAllProjects();
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        boolean exists = portfolioId != null && portfolioRepository.existsById(portfolioId);
        if (principal == null || !exists || !(principal.admin() || row(portfolioId, principal).isPresent())) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PORTFOLIO_NOT_FOUND);
        }
        return true;
    }

    public boolean isBusinessOwner(Long portfolioId) {
        KanopPrincipal principal = CurrentUser.get().orElse(null);
        if (principal == null || portfolioId == null) {
            return false;
        }
        return principal.admin() || row(portfolioId, principal)
                .map(PortfolioMember::getRole).filter(PortfolioRole.BUSINESS_OWNER::equals).isPresent();
    }

    private Optional<PortfolioMember> row(Long portfolioId, KanopPrincipal principal) {
        return memberRepository.findByPortfolioIdAndUserId(portfolioId, principal.id());
    }
}
