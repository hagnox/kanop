// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocPageReview;

public interface DocPageReviewRepository extends JpaRepository<DocPageReview, Long> {

    @Query("select r from DocPageReview r where r.link.id = :linkId and r.reviewedAt is null order by r.createdAt, r.id")
    List<DocPageReview> findPending(@Param("linkId") Long linkId);

    @Query("""
            select r from DocPageReview r join fetch r.link l join fetch l.page p join fetch p.project
            join fetch l.repository
            where p.project.id = :projectId and r.reviewedAt is null order by p.uid, r.createdAt, r.id
            """)
    List<DocPageReview> findPendingInProject(@Param("projectId") Long projectId);

    @Query("select r.link.id from DocPageReview r where r.link.id in :linkIds and r.reviewNumber = :number")
    List<Long> findLinksWithReview(@Param("linkIds") Collection<Long> linkIds, @Param("number") long number);

    // A replayed delivery, or two deliveries of one review processed at once, find the row and add nothing.
    @Modifying
    @Query(value = """
            insert into doc_page_review (created_at, link_id, review_number, title, url, merged_at)
            values (:now, :linkId, :number, :title, :url, :mergedAt)
            on conflict do nothing
            """, nativeQuery = true)
    int insertIfAbsent(@Param("linkId") Long linkId, @Param("number") long number, @Param("title") String title,
                       @Param("url") String url, @Param("mergedAt") Instant mergedAt, @Param("now") Instant now);

    @Modifying(flushAutomatically = true)
    @Query("delete from DocPageReview r where r.link.id = :linkId")
    int deleteByLinkId(@Param("linkId") Long linkId);
}
