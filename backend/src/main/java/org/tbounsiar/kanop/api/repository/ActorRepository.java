// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Actor;

public interface ActorRepository extends JpaRepository<Actor, Long> {

    @Query("select a from Actor a where a.project.id = :projectId order by lower(a.name), a.id")
    List<Actor> findByProjectSorted(@Param("projectId") Long projectId);

    List<Actor> findByProjectIdAndIdIn(Long projectId, Collection<Long> ids);

    Optional<Actor> findByIdAndProjectId(Long id, Long projectId);

    boolean existsByProjectIdAndNameIgnoreCase(Long projectId, String name);

    boolean existsByProjectIdAndNameIgnoreCaseAndIdNot(Long projectId, String name, Long id);

    @Query("select max(a.uid) from Actor a where a.project.id = :projectId")
    Optional<Integer> findMaxUid(@Param("projectId") Long projectId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.ActorStoryCount(a.id, count(s))
            from Story s join s.actors a
            where a.id in :actorIds
            group by a.id
            """)
    List<ActorStoryCount> countStories(@Param("actorIds") Collection<Long> actorIds);
}
