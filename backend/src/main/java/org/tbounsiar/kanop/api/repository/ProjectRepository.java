// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectType;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    // Native and unmapped on Project, so taking a number neither bumps the project version nor publishes a
    // project change. Callers hold the project lock.
    @Modifying
    @Query(value = "update project set last_sprint_number = last_sprint_number + :count where id = :projectId",
            nativeQuery = true)
    void reserveSprintNumbers(@Param("projectId") Long projectId, @Param("count") int count);

    @Query(value = "select last_sprint_number from project where id = :projectId", nativeQuery = true)
    int findLastSprintNumber(@Param("projectId") Long projectId);

    Optional<Project> findByPkey(String pkey);

    boolean existsByPkey(String pkey);

    long countByIdIn(Collection<Long> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Project p where p.id = :id")
    Optional<Project> findByIdForUpdate(@Param("id") Long id);

    @Query("select p.type from Project p where p.id = :id")
    Optional<ProjectType> findTypeById(@Param("id") Long id);

    @Query("""
            select p from Project p join fetch p.team t join fetch t.owner
            where t.owner.id = :userId
               or exists (select 1 from ProjectMember m where m.project = p and m.user.id = :userId)
               or exists (select 1 from TeamMember tm where tm.team = t and tm.user.id = :userId)
               or exists (select 1 from PortfolioMember pm where pm.portfolio = p.portfolio and pm.user.id = :userId)
            order by lower(p.name), p.id
            """)
    List<Project> findMine(@Param("userId") Long userId);

    @Query("""
            select p from Project p join fetch p.team t join fetch t.owner
            where p.privateProject = false
              and t.owner.id <> :userId
              and not exists (select 1 from ProjectMember m where m.project = p and m.user.id = :userId)
              and not exists (select 1 from TeamMember tm where tm.team = t and tm.user.id = :userId)
              and not exists (select 1 from PortfolioMember pm where pm.portfolio = p.portfolio and pm.user.id = :userId)
            order by lower(p.name), p.id
            """)
    List<Project> findPublicNotMember(@Param("userId") Long userId);

    @Query("select p from Project p where p.team.id in :teamIds order by lower(p.name), p.id")
    List<Project> findByTeamIdIn(@Param("teamIds") Collection<Long> teamIds);

    boolean existsByTeamId(Long teamId);

    @Query("select p from Project p where p.portfolio.id in :portfolioIds order by lower(p.name), p.id")
    List<Project> findByPortfolioIdIn(@Param("portfolioIds") Collection<Long> portfolioIds);
}
