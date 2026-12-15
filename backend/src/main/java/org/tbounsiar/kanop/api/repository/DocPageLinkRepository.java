// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageLink;
import org.tbounsiar.kanop.api.model.DocReferenceType;

public interface DocPageLinkRepository extends JpaRepository<DocPageLink, Long> {

    List<DocPageLink> findByPageId(Long pageId);

    @Query("""
            select p from DocPageLink l join l.page p left join fetch p.project left join fetch p.space
            left join fetch p.updatedBy
            where l.targetType = :type and l.targetId = :targetId
            """)
    List<DocPage> findCitingPages(@Param("type") DocReferenceType type, @Param("targetId") Long targetId);

    /** Pages of the story's own project only: counting another project's pages would need a read check per page. */
    @Query("""
            select new org.tbounsiar.kanop.api.repository.StoryCount(s.id, count(distinct p.id))
            from DocPageLink l join l.page p, Story s
            where l.targetType = org.tbounsiar.kanop.api.model.DocReferenceType.STORY and l.targetId = s.id
              and p.project = s.project and s.id in :storyIds
            group by s.id
            """)
    List<StoryCount> findStoryCitationCounts(@Param("storyIds") Collection<Long> storyIds);
}
