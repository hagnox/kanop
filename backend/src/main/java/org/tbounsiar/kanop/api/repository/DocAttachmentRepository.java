// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocContainer;

public interface DocAttachmentRepository extends JpaRepository<DocAttachment, Long> {

    Optional<DocAttachment> findByIdAndProjectId(Long id, Long projectId);

    Optional<DocAttachment> findByIdAndSpaceId(Long id, Long spaceId);

    default Optional<DocAttachment> find(DocContainer container, Long id) {
        return container.isSpace() ? findByIdAndSpaceId(id, container.spaceId())
                : findByIdAndProjectId(id, container.projectId());
    }

    @Query("select a from DocAttachment a left join fetch a.updatedBy where a.page.id = :pageId order by a.id")
    List<DocAttachment> findByPage(@Param("pageId") Long pageId);

    long countByPageId(Long pageId);

    @Query("select coalesce(sum(a.size), 0) from DocAttachment a where a.project.id = :projectId")
    long totalSize(@Param("projectId") Long projectId);

    @Query("select coalesce(sum(a.size), 0) from DocAttachment a where a.space.id = :spaceId")
    long totalSpaceSize(@Param("spaceId") Long spaceId);

    default long totalSize(DocContainer container) {
        return container.isSpace() ? totalSpaceSize(container.spaceId()) : totalSize(container.projectId());
    }

    @Query("select coalesce(sum(a.size), 0) from DocAttachment a where a.chargedTo.id = :userId")
    long totalSizeChargedTo(@Param("userId") Long userId);
}
