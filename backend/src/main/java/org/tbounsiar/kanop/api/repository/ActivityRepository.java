// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.StoryState;

public interface ActivityRepository extends JpaRepository<Activity, Long> {

    String FEED_FILTER = """
            where a.targetType = org.tbounsiar.kanop.api.model.CommentTargetType.STORY
              and a.code in :codes
              and (a.user is null or a.user.id <> :userId)
              and (a.project.team.owner.id = :userId
                   or exists (select 1 from ProjectMember m where m.project = a.project and m.user.id = :userId)
                   or exists (select 1 from TeamMember tm where tm.team = a.project.team and tm.user.id = :userId))
              and (:allProjects = true or a.project.id in :projectIds)
            """;

    List<Activity> findByProjectIdAndTargetTypeAndTargetIdOrderByIdDesc(Long projectId,
                                                                        CommentTargetType targetType,
                                                                        Long targetId);

    Optional<Activity> findFirstByTargetTypeAndTargetIdAndSnapshotIsNotNullOrderByIdDesc(
            CommentTargetType targetType, Long targetId);

    /** Story activities of the user's projects by other users, newest first, with the story (still existing). */
    @Query("select a, s from Activity a join fetch a.project left join fetch a.user "
            + "join Story s on s.id = a.targetId " + FEED_FILTER + " order by a.id desc")
    List<Object[]> findFeed(@Param("userId") Long userId, @Param("codes") Collection<ActivityCode> codes,
                            @Param("allProjects") boolean allProjects,
                            @Param("projectIds") Collection<Long> projectIds, Pageable page);

    @Query("select count(a) from Activity a join Story s on s.id = a.targetId " + FEED_FILTER
            + " and a.createdAt > :since")
    long countFeedSince(@Param("userId") Long userId, @Param("codes") Collection<ActivityCode> codes,
                        @Param("allProjects") boolean allProjects, @Param("projectIds") Collection<Long> projectIds,
                        @Param("since") Instant since);

    /**
     * State changes into {@code states} of the project's stories now in {@code current} that reached
     * {@code reached} in [start, end), oldest first per story.
     */
    @Query("""
            select new org.tbounsiar.kanop.api.repository.StoryStateChange(s.id, s.uid, s.name, a.newValue,
                   a.createdAt)
            from Story s join Activity a on a.targetId = s.id
              and a.targetType = org.tbounsiar.kanop.api.model.CommentTargetType.STORY
              and a.code = org.tbounsiar.kanop.api.model.ActivityCode.STATE
            where s.project.id = :projectId and s.state = :current and a.newValue in :states
              and exists (select 1 from Activity r where r.targetId = s.id
                          and r.targetType = org.tbounsiar.kanop.api.model.CommentTargetType.STORY
                          and r.code = org.tbounsiar.kanop.api.model.ActivityCode.STATE
                          and r.newValue = :reached and r.createdAt >= :start and r.createdAt < :end)
            order by s.id, a.createdAt, a.id
            """)
    List<StoryStateChange> findStateChanges(@Param("projectId") Long projectId,
                                            @Param("current") StoryState current,
                                            @Param("states") Collection<String> states,
                                            @Param("reached") String reached,
                                            @Param("start") Instant start, @Param("end") Instant end);
}
