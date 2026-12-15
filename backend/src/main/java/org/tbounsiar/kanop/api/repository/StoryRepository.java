// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;

public interface StoryRepository extends JpaRepository<Story, Long> {

    List<Story> findByProjectIdOrderByRank(Long projectId);

    List<Story> findByProjectIdAndStateOrderByRank(Long projectId, StoryState state);

    List<Story> findBySprintIdOrderByRank(Long sprintId);

    List<Story> findByFeatureId(Long featureId);

    List<Story> findByDependsOnId(Long dependsOnId);

    Optional<Story> findByIdAndProjectId(Long id, Long projectId);

    Optional<Story> findByProjectIdAndUid(Long projectId, int uid);

    boolean existsByProjectIdAndName(Long projectId, String name);

    boolean existsByProjectIdAndNameAndIdNot(Long projectId, String name, Long id);

    boolean existsByIdAndProjectIdAndCreatorId(Long id, Long projectId, Long creatorId);

    boolean existsByIdAndProjectIdAndCreatorIdAndState(Long id, Long projectId, Long creatorId, StoryState state);

    @Query("""
            select s from Story s left join fetch s.creator
            where s.project.id = :projectId and s.state in :states
            order by s.rank, s.id
            """)
    List<Story> findBucket(@Param("projectId") Long projectId, @Param("states") Collection<StoryState> states);

    @Query("""
            select s from Story s left join fetch s.creator
            where s.project.id = :projectId and s.state in :states
            and (:featureId is null or s.feature.id = :featureId)
            and (:sprintId is null or s.sprint.id = :sprintId)
            order by s.rank, s.id
            """)
    List<Story> findFiltered(@Param("projectId") Long projectId, @Param("states") Collection<StoryState> states,
            @Param("featureId") Long featureId, @Param("sprintId") Long sprintId);

    @Query("select max(s.uid) from Story s where s.project.id = :projectId")
    Optional<Integer> findMaxUid(@Param("projectId") Long projectId);

    @Query("select max(s.rank) from Story s where s.project.id = :projectId and s.state = :state")
    Optional<Integer> findMaxRankByState(@Param("projectId") Long projectId, @Param("state") StoryState state);

    @Query("select max(s.rank) from Story s where s.sprint.id = :sprintId")
    Optional<Integer> findMaxRankInSprint(@Param("sprintId") Long sprintId);

    @Query("""
            select s from Story s left join fetch s.creator
            where s.sprint.id = :sprintId
            order by s.rank, s.id
            """)
    List<Story> findSprintBucket(@Param("sprintId") Long sprintId);

    @Query("""
            select s from Story s left join fetch s.creator
            where s.sprint.release.id = :releaseId
            order by s.sprint.orderNumber, s.rank, s.id
            """)
    List<Story> findByReleaseId(@Param("releaseId") Long releaseId);

    @Query("select sum(s.effort) from Story s where s.sprint.id = :sprintId")
    Optional<BigDecimal> sumEffortBySprint(@Param("sprintId") Long sprintId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.SprintStoryStats(s.sprint.id, count(s),
                count(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then 1 end),
                sum(s.effort))
            from Story s where s.sprint.id in :sprintIds group by s.sprint.id
            """)
    List<SprintStoryStats> findSprintStats(@Param("sprintIds") Collection<Long> sprintIds);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.ReleaseStoryStats(s.sprint.release.id, sum(s.effort),
                sum(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then s.effort end))
            from Story s where s.sprint.release.id in :releaseIds group by s.sprint.release.id
            """)
    List<ReleaseStoryStats> findReleaseStats(@Param("releaseIds") Collection<Long> releaseIds);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.SprintStoryTotals(count(s),
                count(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then 1 end),
                sum(s.effort),
                sum(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then s.effort end))
            from Story s where s.sprint.id = :sprintId
            """)
    SprintStoryTotals findSprintTotals(@Param("sprintId") Long sprintId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.FeatureStoryCount(s.feature.id, count(s),
                count(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then 1 end))
            from Story s where s.project.id = :projectId and s.feature is not null group by s.feature.id
            """)
    List<FeatureStoryCount> countByFeature(@Param("projectId") Long projectId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.FeatureStoryCount(s.feature.id, count(s),
                count(case when s.state = org.tbounsiar.kanop.api.model.StoryState.DONE then 1 end))
            from Story s where s.sprint.release.id = :releaseId and s.feature is not null group by s.feature.id
            """)
    List<FeatureStoryCount> countByFeatureInRelease(@Param("releaseId") Long releaseId);

    @Query("select new org.tbounsiar.kanop.api.repository.StateCount(s.state, count(s)) from Story s "
            + "where s.project.id = :projectId group by s.state")
    List<StateCount> countByState(@Param("projectId") Long projectId);

    @Query("select sum(s.effort) from Story s where s.sprint.release.id = :releaseId")
    Optional<BigDecimal> sumEffortByRelease(@Param("releaseId") Long releaseId);

    @Query("""
            select sum(s.effort) from Story s
            where s.sprint is null and s.state = org.tbounsiar.kanop.api.model.StoryState.ESTIMATED
            and s.feature.release.id = :releaseId
            """)
    Optional<BigDecimal> sumBacklogEffortByFeatureRelease(@Param("releaseId") Long releaseId);

    @Query("select count(s) from Story s join s.tags tag where tag.id = :tagId")
    long countByTag(@Param("tagId") Long tagId);

    @Query("""
            select s from Story s
            where s.project.id = :projectId and s.sprint is null and s.state in :states
            order by s.kanbanRank, s.rank, s.id
            """)
    List<Story> findKanbanStories(@Param("projectId") Long projectId,
                                  @Param("states") Collection<StoryState> states);
}
