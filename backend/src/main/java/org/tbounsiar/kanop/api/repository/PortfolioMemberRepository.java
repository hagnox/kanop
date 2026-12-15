// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.PortfolioMember;
import org.tbounsiar.kanop.api.model.PortfolioRole;

public interface PortfolioMemberRepository extends JpaRepository<PortfolioMember, Long> {

    Optional<PortfolioMember> findByPortfolioIdAndUserId(Long portfolioId, Long userId);

    @Query("select m from PortfolioMember m join fetch m.user u where m.portfolio.id = :portfolioId"
            + " order by m.role, lower(u.lastName), lower(u.firstName), u.id")
    List<PortfolioMember> findWithUserByPortfolioId(@Param("portfolioId") Long portfolioId);

    long countByPortfolioIdAndRole(Long portfolioId, PortfolioRole role);

    @Query("select m from PortfolioMember m where m.user.id = :userId and m.portfolio.id in :portfolioIds")
    List<PortfolioMember> findByUserIdAndPortfolioIdIn(@Param("userId") Long userId,
                                                       @Param("portfolioIds") Collection<Long> portfolioIds);
}
