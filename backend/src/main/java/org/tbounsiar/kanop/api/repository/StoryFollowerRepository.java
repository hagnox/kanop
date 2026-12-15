// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.StoryFollower;

public interface StoryFollowerRepository extends JpaRepository<StoryFollower, Long> {

    @Query("""
            select f from StoryFollower f join fetch f.user u
            where f.story.id = :storyId
            order by u.firstName, u.lastName, u.username
            """)
    List<StoryFollower> findWithUserByStoryId(@Param("storyId") Long storyId);

    @Query("select f from StoryFollower f join fetch f.user where f.story.id in :storyIds")
    List<StoryFollower> findWithUserByStoryIdIn(@Param("storyIds") Collection<Long> storyIds);

    boolean existsByStoryIdAndUserId(Long storyId, Long userId);

    // Insert-if-absent in one statement: a concurrent follow of the same story never fails the caller.
    @Modifying(flushAutomatically = true)
    @Query(value = """
            insert into story_follower (version, created_at, updated_at, story_id, user_id)
            values (0, :now, :now, :storyId, :userId)
            on conflict do nothing
            """, nativeQuery = true)
    int insertIfAbsent(@Param("storyId") Long storyId, @Param("userId") Long userId, @Param("now") Instant now);

    @Modifying(flushAutomatically = true)
    @Query("delete from StoryFollower f where f.story.id = :storyId and f.user.id = :userId")
    int deleteByStoryIdAndUserId(@Param("storyId") Long storyId, @Param("userId") Long userId);
}
