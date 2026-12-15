// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.PokerRound;
import org.tbounsiar.kanop.api.model.PokerVote;
import org.tbounsiar.kanop.api.model.PokerVoteState;

public interface PokerVoteRepository extends JpaRepository<PokerVote, Long> {

    @EntityGraph(attributePaths = {"rounds", "story", "openedBy", "closedBy"})
    Optional<PokerVote> findByIdAndProjectId(Long id, Long projectId);

    @EntityGraph(attributePaths = {"rounds", "story", "openedBy", "closedBy"})
    List<PokerVote> findByProjectIdAndStateOrderById(Long projectId, PokerVoteState state);

    @EntityGraph(attributePaths = {"rounds", "story", "openedBy", "closedBy"})
    List<PokerVote> findByProjectIdAndStoryIdOrderByIdDesc(Long projectId, Long storyId, Limit limit);

    boolean existsByStoryIdAndState(Long storyId, PokerVoteState state);

    List<PokerVote> findByStoryIdAndStateOrderByIdDesc(Long storyId, PokerVoteState state);

    // Loads the cards of the rounds (and their voters) in one query: the rounds come with the votes above.
    @Query("select distinct r from PokerRound r left join fetch r.cards c left join fetch c.voter where r in :rounds")
    List<PokerRound> fetchCards(@Param("rounds") Collection<PokerRound> rounds);

    default <T extends Collection<PokerVote>> T withCards(T votes) {
        List<PokerRound> rounds = votes.stream().flatMap(vote -> vote.getRounds().stream()).toList();
        if (!rounds.isEmpty()) {
            fetchCards(rounds);
        }
        return votes;
    }
}
