// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.model.DevLinkKind;
import org.tbounsiar.kanop.api.model.DevLinkState;

public interface DevLinkRepository extends JpaRepository<DevLink, Long> {

    List<DevLink> findByRepositoryIdAndKindAndExternalKey(Long repositoryId, DevLinkKind kind, String externalKey);

    boolean existsByRepositoryIdAndKindAndExternalKey(Long repositoryId, DevLinkKind kind, String externalKey);

    boolean existsByRepositoryIdAndHeadSha(Long repositoryId, String headSha);

    // Links of the story itself and of its tasks, newest first.
    @Query("select l from DevLink l join fetch l.repository r join fetch r.connection left join fetch l.author "
            + "where l.projectId = :projectId and (l.storyId = :storyId or l.taskId in "
            + "(select t.id from Task t where t.story.id = :storyId)) order by l.occurredAt desc, l.id desc")
    List<DevLink> findForStory(@Param("projectId") Long projectId, @Param("storyId") Long storyId);

    @Query("select l from DevLink l join fetch l.repository r join fetch r.connection left join fetch l.author "
            + "where l.projectId = :projectId and l.taskId = :taskId order by l.occurredAt desc, l.id desc")
    List<DevLink> findForTask(@Param("projectId") Long projectId, @Param("taskId") Long taskId);

    @Modifying
    @Query("update DevLink l set l.state = :state, l.version = l.version + 1 "
            + "where l.repository.id = :repositoryId and l.kind = :kind and l.externalKey = :externalKey")
    int updateState(@Param("repositoryId") Long repositoryId, @Param("kind") DevLinkKind kind,
                    @Param("externalKey") String externalKey, @Param("state") DevLinkState state);
}
