// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocPageVersion;

public interface DocPageVersionRepository extends JpaRepository<DocPageVersion, Long> {

    Optional<DocPageVersion> findByPageIdAndNumber(Long pageId, int number);

    // Without the bodies: up to 512 KiB each.
    @Query("""
            select new org.tbounsiar.kanop.api.repository.DocPageVersionRow(v.number, v.title, v.createdAt, a)
            from DocPageVersion v left join v.author a
            where v.page.id = :pageId
            order by v.number desc
            """)
    List<DocPageVersionRow> findRows(@Param("pageId") Long pageId);

    @Modifying
    @Query("delete from DocPageVersion v where v.page.id = :pageId and v.number <= :number")
    int deleteUpTo(@Param("pageId") Long pageId, @Param("number") int number);
}
