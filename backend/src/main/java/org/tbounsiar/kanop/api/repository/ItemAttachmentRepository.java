// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.ItemAttachment;

public interface ItemAttachmentRepository extends JpaRepository<ItemAttachment, Long> {

    Optional<ItemAttachment> findByIdAndProjectId(Long id, Long projectId);

    @Query("select a from ItemAttachment a left join fetch a.createdBy where a.story.id = :id order by a.id")
    List<ItemAttachment> findByStory(@Param("id") Long id);

    @Query("select a from ItemAttachment a left join fetch a.createdBy where a.task.id = :id order by a.id")
    List<ItemAttachment> findByTask(@Param("id") Long id);

    @Query("select a from ItemAttachment a left join fetch a.createdBy where a.feature.id = :id order by a.id")
    List<ItemAttachment> findByFeature(@Param("id") Long id);

    @Query("select a from ItemAttachment a left join fetch a.createdBy where a.release.id = :id order by a.id")
    List<ItemAttachment> findByRelease(@Param("id") Long id);

    @Query("select a from ItemAttachment a left join fetch a.createdBy where a.sprint.id = :id order by a.id")
    List<ItemAttachment> findBySprint(@Param("id") Long id);

    default List<ItemAttachment> findByTarget(AttachmentTargetType type, Long id) {
        return switch (type) {
            case STORY -> findByStory(id);
            case TASK -> findByTask(id);
            case FEATURE -> findByFeature(id);
            case RELEASE -> findByRelease(id);
            case SPRINT -> findBySprint(id);
        };
    }

    long countByStoryId(Long id);

    long countByTaskId(Long id);

    long countByFeatureId(Long id);

    long countByReleaseId(Long id);

    long countBySprintId(Long id);

    default long countByTarget(AttachmentTargetType type, Long id) {
        return switch (type) {
            case STORY -> countByStoryId(id);
            case TASK -> countByTaskId(id);
            case FEATURE -> countByFeatureId(id);
            case RELEASE -> countByReleaseId(id);
            case SPRINT -> countBySprintId(id);
        };
    }

    @Query("select new org.tbounsiar.kanop.api.repository.ItemCount(a.story.id, count(a)) from ItemAttachment a"
            + " where a.story.id in :ids group by a.story.id")
    List<ItemCount> countByStories(@Param("ids") Collection<Long> ids);

    @Query("select new org.tbounsiar.kanop.api.repository.ItemCount(a.task.id, count(a)) from ItemAttachment a"
            + " where a.task.id in :ids group by a.task.id")
    List<ItemCount> countByTasks(@Param("ids") Collection<Long> ids);

    @Query("select new org.tbounsiar.kanop.api.repository.ItemCount(a.feature.id, count(a)) from ItemAttachment a"
            + " where a.feature.id in :ids group by a.feature.id")
    List<ItemCount> countByFeatures(@Param("ids") Collection<Long> ids);

    @Query("select new org.tbounsiar.kanop.api.repository.ItemCount(a.release.id, count(a)) from ItemAttachment a"
            + " where a.release.id in :ids group by a.release.id")
    List<ItemCount> countByReleases(@Param("ids") Collection<Long> ids);

    @Query("select new org.tbounsiar.kanop.api.repository.ItemCount(a.sprint.id, count(a)) from ItemAttachment a"
            + " where a.sprint.id in :ids group by a.sprint.id")
    List<ItemCount> countBySprints(@Param("ids") Collection<Long> ids);

    default List<ItemCount> countByTargets(AttachmentTargetType type, Collection<Long> ids) {
        return switch (type) {
            case STORY -> countByStories(ids);
            case TASK -> countByTasks(ids);
            case FEATURE -> countByFeatures(ids);
            case RELEASE -> countByReleases(ids);
            case SPRINT -> countBySprints(ids);
        };
    }

    // A story turned into a feature or a task hands its files over before it is deleted (the item columns are not
    // updatable through the entity). The persistence context is flushed first and cleared after, so the new item is
    // read again with its attachment count.
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "update item_attachment set story_id = null, feature_id = :featureId where story_id = :storyId",
            nativeQuery = true)
    int moveStoryToFeature(@Param("storyId") Long storyId, @Param("featureId") Long featureId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "update item_attachment set story_id = null, task_id = :taskId where story_id = :storyId",
            nativeQuery = true)
    int moveStoryToTask(@Param("storyId") Long storyId, @Param("taskId") Long taskId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "update item_attachment set task_id = null, story_id = :storyId where task_id = :taskId",
            nativeQuery = true)
    int moveTaskToStory(@Param("taskId") Long taskId, @Param("storyId") Long storyId);

    @Query("select coalesce(sum(a.size), 0) from ItemAttachment a where a.project.id = :projectId")
    long totalSize(@Param("projectId") Long projectId);

    @Query("select coalesce(sum(a.size), 0) from ItemAttachment a where a.chargedTo.id = :userId")
    long totalSizeChargedTo(@Param("userId") Long userId);
}
