// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;

public interface RetrospectiveCardRepository extends JpaRepository<RetrospectiveCard, Long> {

    @Query("select c from RetrospectiveCard c left join fetch c.task left join fetch c.story"
            + " where c.board.id = :boardId order by c.id")
    List<RetrospectiveCard> findByBoard(@Param("boardId") Long boardId);

    Optional<RetrospectiveCard> findByIdAndBoardId(Long id, Long boardId);

    long countByBoardId(Long boardId);

    long countByBoardIdAndAuthorId(Long boardId, Long authorId);

    @Query("select c.board.id, count(c) from RetrospectiveCard c where c.project.id = :projectId group by c.board.id")
    List<Object[]> countByBoard(@Param("projectId") Long projectId);
}
