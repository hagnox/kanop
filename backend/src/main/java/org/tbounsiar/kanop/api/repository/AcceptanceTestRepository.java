// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.AcceptanceTest;

public interface AcceptanceTestRepository extends JpaRepository<AcceptanceTest, Long> {

    @Query("select a from AcceptanceTest a join fetch a.creator where a.story.id = :storyId order by a.rank")
    List<AcceptanceTest> findByStoryIdOrderByRank(@Param("storyId") Long storyId);

    Optional<AcceptanceTest> findByIdAndStoryId(Long id, Long storyId);

    Optional<AcceptanceTest> findByProjectIdAndUid(Long projectId, int uid);

    @Query("select max(a.uid) from AcceptanceTest a where a.project.id = :projectId")
    Optional<Integer> findMaxUid(@Param("projectId") Long projectId);

    @Query("select max(a.rank) from AcceptanceTest a where a.story.id = :storyId")
    Optional<Integer> findMaxRank(@Param("storyId") Long storyId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.AcceptanceTestStats(a.story.id, count(a),
                sum(case when a.state = org.tbounsiar.kanop.api.model.AcceptanceTestState.FAILED then 1L else 0L end),
                sum(case when a.state = org.tbounsiar.kanop.api.model.AcceptanceTestState.TO_CHECK then 1L else 0L end))
            from AcceptanceTest a
            where a.story.id in :storyIds
            group by a.story.id
            """)
    List<AcceptanceTestStats> findStats(@Param("storyIds") Collection<Long> storyIds);
}
