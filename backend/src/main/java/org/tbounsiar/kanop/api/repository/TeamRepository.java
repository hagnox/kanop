// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Team;

public interface TeamRepository extends JpaRepository<Team, Long> {

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    Page<Team> findByProvisionedTrue(Pageable pageable);

    Optional<Team> findByProvisionedTrueAndNameIgnoreCase(String name);

    Optional<Team> findByProvisionedTrueAndExternalId(String externalId);

    Optional<Team> findByProvisionedTrueAndId(Long id);

    Optional<Team> findByExternalId(String externalId);

    @Query("select t from Team t join fetch t.owner order by lower(t.name), t.id")
    List<Team> findAllSorted();

    // Teams the user may manage: owned, or Scrum Master of (legacy listByUser).
    @Query("""
            select t from Team t join fetch t.owner
            where t.owner.id = :userId
               or exists (select 1 from TeamMember m where m.team = t and m.user.id = :userId
                          and m.role = org.tbounsiar.kanop.api.model.TeamRole.SCRUM_MASTER)
            order by lower(t.name), t.id
            """)
    List<Team> findManagedBy(@Param("userId") Long userId);
}
