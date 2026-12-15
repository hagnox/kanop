// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.RetrospectiveVote;

public interface RetrospectiveVoteRepository extends JpaRepository<RetrospectiveVote, Long> {

    @Query("select v from RetrospectiveVote v where v.board.id = :boardId")
    List<RetrospectiveVote> findByBoard(@Param("boardId") Long boardId);

    List<RetrospectiveVote> findByCardId(Long cardId);

    long countByBoardIdAndUserId(Long boardId, Long userId);

    boolean existsByCardIdAndUserId(Long cardId, Long userId);

    @Query("select v from RetrospectiveVote v where v.card.id = :cardId and v.user.id = :userId")
    List<RetrospectiveVote> findByCardAndUser(@Param("cardId") Long cardId, @Param("userId") Long userId);
}
