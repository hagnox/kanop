// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.TimeboxState;

public interface SprintRepository extends JpaRepository<Sprint, Long> {

    List<Sprint> findByReleaseIdOrderByOrderNumber(Long releaseId);

    Optional<Sprint> findByIdAndReleaseProjectId(Long id, Long projectId);

    Optional<Sprint> findByProjectIdAndNumber(Long projectId, int number);

    boolean existsByReleaseProjectIdAndStateAndIdNot(Long projectId, TimeboxState state, Long id);

    @Query("""
            select s from Sprint s join fetch s.release r
            where r.project.id = :projectId
            order by r.orderNumber, s.orderNumber
            """)
    List<Sprint> findByProject(@Param("projectId") Long projectId);

    @Query("""
            select s from Sprint s join fetch s.release r
            where r.project.id in :projectIds
            order by r.orderNumber, s.orderNumber
            """)
    List<Sprint> findByProjects(@Param("projectIds") Collection<Long> projectIds);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.ReleaseSprintCount(s.release.id, count(s),
                sum(case when s.state = org.tbounsiar.kanop.api.model.TimeboxState.DONE then 0 else 1 end))
            from Sprint s where s.release.id in :releaseIds group by s.release.id
            """)
    List<ReleaseSprintCount> countByRelease(@Param("releaseIds") Collection<Long> releaseIds);

    @Query("""
            select s.velocity from Sprint s
            where s.release.project.team.id = :teamId
              and s.state = org.tbounsiar.kanop.api.model.TimeboxState.DONE
            order by s.doneAt desc nulls last, s.id desc
            """)
    List<BigDecimal> findDoneVelocitiesOfTeam(@Param("teamId") Long teamId, Pageable page);
}
