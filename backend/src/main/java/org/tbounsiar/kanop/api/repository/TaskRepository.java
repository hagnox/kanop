// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskState;
import org.tbounsiar.kanop.api.model.TaskType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskRepository extends JpaRepository<Task, Long> {

    List<Task> findBySprintIdOrderByRank(Long sprintId);

    List<Task> findByStoryIdOrderByRank(Long storyId);

    Optional<Task> findByProjectIdAndUid(Long projectId, int uid);

    @Query("select new org.tbounsiar.kanop.api.repository.TaskStats(t.story.id, count(t), "
            + "count(case when t.state = org.tbounsiar.kanop.api.model.TaskState.DONE then 1 end), sum(t.estimation)) "
            + "from Task t where t.story.id in :storyIds group by t.story.id")
    List<TaskStats> findStats(@Param("storyIds") Collection<Long> storyIds);

    @Query("select max(t.uid) from Task t where t.project.id = :projectId")
    Optional<Integer> findMaxUid(@Param("projectId") Long projectId);

    Optional<Task> findByIdAndProjectId(Long id, Long projectId);

    boolean existsByIdAndProjectIdAndResponsibleId(Long id, Long projectId, Long responsibleId);

    boolean existsByIdAndProjectIdAndResponsibleIsNull(Long id, Long projectId);

    boolean existsByIdAndProjectIdAndCreatorId(Long id, Long projectId, Long creatorId);

    @Query("select max(t.rank) from Task t where t.story.id = :storyId and t.state = :state")
    Optional<Integer> findMaxRankInStory(@Param("storyId") Long storyId, @Param("state") TaskState state);

    @Query("""
            select max(t.rank) from Task t
            where t.sprint.id = :sprintId and t.story is null and t.type = :type and t.state = :state
            """)
    Optional<Integer> findMaxRankInSprint(@Param("sprintId") Long sprintId, @Param("type") TaskType type,
            @Param("state") TaskState state);

    @Query("""
            select t from Task t left join fetch t.responsible left join fetch t.creator
            where t.story.id = :storyId and t.state = :state
            order by t.rank, t.id
            """)
    List<Task> findStoryBucket(@Param("storyId") Long storyId, @Param("state") TaskState state);

    @Query("""
            select t from Task t left join fetch t.responsible left join fetch t.creator
            where t.sprint.id = :sprintId and t.story is null and t.type = :type and t.state = :state
            order by t.rank, t.id
            """)
    List<Task> findSprintBucket(@Param("sprintId") Long sprintId, @Param("type") TaskType type,
            @Param("state") TaskState state);

    @Query("""
            select t from Task t left join fetch t.responsible left join fetch t.creator
            where t.story.id = :storyId
            order by t.rank, t.id
            """)
    List<Task> findDetailedByStory(@Param("storyId") Long storyId);

    @Query("""
            select t from Task t left join fetch t.story left join fetch t.responsible left join fetch t.creator
            where t.sprint.id = :sprintId
            """)
    List<Task> findDetailedBySprint(@Param("sprintId") Long sprintId);

    List<Task> findByStoryIdIn(Collection<Long> storyIds);

    /**
     * The open tasks of a user that are on someone's board: in a sprint not done yet, or in a Kanban
     * project (no sprint). Tasks of stories not planned yet are left out, like in legacy.
     */
    @Query("""
            select t from Task t join fetch t.project p left join fetch t.sprint s left join fetch t.story
            left join fetch t.responsible left join fetch t.creator
            where t.responsible.id = :userId and t.state <> org.tbounsiar.kanop.api.model.TaskState.DONE
            and ((s is not null and s.state <> org.tbounsiar.kanop.api.model.TimeboxState.DONE)
                 or (s is null and p.type = org.tbounsiar.kanop.api.model.ProjectType.KANBAN))
            """)
    List<Task> findOpenOnBoardByResponsible(@Param("userId") Long userId);

    @Query("""
            select t from Task t left join fetch t.story left join fetch t.responsible left join fetch t.creator
            where t.sprint.id = :sprintId and t.responsible.id = :userId
            """)
    List<Task> findDetailedBySprintAndResponsible(@Param("sprintId") Long sprintId, @Param("userId") Long userId);

    @Query("select distinct t.repository.id from Task t where t.story.id = :storyId and t.repository is not null")
    List<Long> findRepositoryIdsByStory(@Param("storyId") Long storyId);

    List<Task> findBySprintIdAndStoryIsNull(Long sprintId);

    List<Task> findBySprintIdInAndStoryIsNull(Collection<Long> sprintIds);

    @Query("select sum(t.estimation) from Task t where t.sprint.id = :sprintId")
    Optional<java.math.BigDecimal> sumEstimationBySprint(@Param("sprintId") Long sprintId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.SprintTaskStats(t.sprint.id, sum(t.estimation))
            from Task t where t.sprint.id in :sprintIds group by t.sprint.id
            """)
    List<SprintTaskStats> findSprintStats(@Param("sprintIds") Collection<Long> sprintIds);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.SprintTaskTotals(count(t),
                count(case when t.state = org.tbounsiar.kanop.api.model.TaskState.DONE then 1 end),
                sum(t.estimation), sum(t.spent))
            from Task t where t.sprint.id = :sprintId
            """)
    SprintTaskTotals findSprintTotals(@Param("sprintId") Long sprintId);

    @Query("select count(t) from Task t join t.tags tag where tag.id = :tagId")
    long countByTag(@Param("tagId") Long tagId);

    long countBySprintIdAndTypeAndStateAndIdNot(Long sprintId, TaskType type, TaskState state, Long id);
}
