// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocPageCodeLink;

public interface DocPageCodeLinkRepository extends JpaRepository<DocPageCodeLink, Long> {

    Optional<DocPageCodeLink> findByPageId(Long pageId);

    @Query("""
            select l from DocPageCodeLink l join fetch l.page p join fetch p.project
            where l.repository.id = :repositoryId order by l.id
            """)
    List<DocPageCodeLink> findByRepositoryId(@Param("repositoryId") Long repositoryId);
}
