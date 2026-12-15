// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.PokerRound;

public interface PokerRoundRepository extends JpaRepository<PokerRound, Long> {

    @Query("select r.id, r.vote.id from PokerRound r where r.id in :ids")
    List<Object[]> findRoundAndVoteIds(@Param("ids") Collection<Long> ids);

    default Map<Long, Long> findVoteIdsByRound(Collection<Long> ids) {
        return findRoundAndVoteIds(ids).stream()
                .collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));
    }
}
