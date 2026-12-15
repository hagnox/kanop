// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.TimeboxState;

public interface ReleaseRepository extends JpaRepository<Release, Long> {

    @Query("""
            select r from Release r where r.project.id in :projectIds and r.endDate > :day
            order by r.orderNumber
            """)
    List<Release> findEndingAfter(@Param("projectIds") Collection<Long> projectIds, @Param("day") LocalDate day);

    List<Release> findByProjectIdOrderByOrderNumber(Long projectId);

    Optional<Release> findByProjectIdAndName(Long projectId, String name);

    Optional<Release> findByIdAndProjectId(Long id, Long projectId);

    Optional<Release> findByProjectIdAndOrderNumber(Long projectId, int orderNumber);

    boolean existsByProjectIdAndName(Long projectId, String name);

    boolean existsByProjectIdAndNameAndIdNot(Long projectId, String name, Long id);

    boolean existsByProjectIdAndStateAndIdNot(Long projectId, TimeboxState state, Long id);
}
