// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Portfolio;

public interface PortfolioRepository extends JpaRepository<Portfolio, Long> {

    // Member changes of one portfolio run one after the other, so two business owners cannot demote each other.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Portfolio p where p.id = :id")
    Optional<Portfolio> findByIdForUpdate(@Param("id") Long id);

    boolean existsByFkey(String fkey);

    boolean existsByFkeyAndIdNot(String fkey, Long id);

    @Query("""
            select p from Portfolio p
            where exists (select m from PortfolioMember m where m.portfolio = p and m.user.id = :userId)
              and (:pattern is null or lower(p.name) like :pattern escape '\\')
            order by lower(p.name), p.id
            """)
    List<Portfolio> findOfMember(@Param("userId") Long userId, @Param("pattern") String pattern);

    @Query("""
            select p from Portfolio p
            where :pattern is null
               or lower(p.name) like :pattern escape '\\'
               or lower(p.fkey) like :pattern escape '\\'
            """)
    Page<Portfolio> search(@Param("pattern") String pattern, Pageable pageable);
}
