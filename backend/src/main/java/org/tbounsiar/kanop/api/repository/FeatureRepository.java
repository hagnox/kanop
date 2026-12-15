// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Feature;

public interface FeatureRepository extends JpaRepository<Feature, Long> {

    List<Feature> findByProjectIdOrderByRank(Long projectId);

    List<Feature> findByReleaseIdInOrderByRank(Collection<Long> releaseIds);

    Optional<Feature> findByIdAndProjectId(Long id, Long projectId);

    Optional<Feature> findByProjectIdAndUid(Long projectId, int uid);

    boolean existsByProjectIdAndName(Long projectId, String name);

    boolean existsByProjectIdAndNameAndIdNot(Long projectId, String name, Long id);

    @Query("select max(f.uid) from Feature f where f.project.id = :projectId")
    Optional<Integer> findMaxUid(@Param("projectId") Long projectId);

    @Query("select max(f.rank) from Feature f where f.project.id = :projectId")
    Optional<Integer> findMaxRank(@Param("projectId") Long projectId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.FeatureStats(s.feature.id, count(s),
                sum(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then 1L else 0L end),
                sum(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE
                           or s.state = org.tbounsiar.kanop.api.model.StoryState.IN_PROGRESS then 1L else 0L end),
                sum(s.effort))
            from Story s
            where s.feature.id in :featureIds
            group by s.feature.id
            """)
    List<FeatureStats> findStats(@Param("featureIds") Collection<Long> featureIds);

    @Query("select count(f) from Feature f join f.tags tag where tag.id = :tagId")
    long countByTag(@Param("tagId") Long tagId);
}
