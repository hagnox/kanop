// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Comment;

public interface CommentRepository extends JpaRepository<Comment, Long> {

    @Query("select c from Comment c join fetch c.author where c.story.id = :storyId order by c.createdAt, c.id")
    List<Comment> findByStory(@Param("storyId") Long storyId);

    @Query("select c from Comment c join fetch c.author where c.task.id = :taskId order by c.createdAt, c.id")
    List<Comment> findByTask(@Param("taskId") Long taskId);

    @Query("select c from Comment c join fetch c.author where c.feature.id = :featureId order by c.createdAt, c.id")
    List<Comment> findByFeature(@Param("featureId") Long featureId);

    @Query("select c from Comment c join fetch c.author where c.docPage.id = :pageId order by c.createdAt, c.id")
    List<Comment> findByDocPage(@Param("pageId") Long pageId);

    @Query("select new org.tbounsiar.kanop.api.repository.StoryCount(c.story.id, count(c)) "
            + "from Comment c where c.story.id in :storyIds group by c.story.id")
    List<StoryCount> findStoryStats(@Param("storyIds") Collection<Long> storyIds);

    Optional<Comment> findByIdAndProjectId(Long id, Long projectId);

    Optional<Comment> findByIdAndSpaceId(Long id, Long spaceId);
}
