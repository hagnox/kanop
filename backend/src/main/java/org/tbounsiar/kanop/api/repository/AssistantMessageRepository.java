// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.model.AssistantMessage;
import org.tbounsiar.kanop.api.model.AssistantMessage.Confirmation;

public interface AssistantMessageRepository extends JpaRepository<AssistantMessage, Long> {

    List<AssistantMessage> findByConversationIdOrderByIdAsc(Long conversationId);

    long countByConversationId(Long conversationId);

    Optional<AssistantMessage> findFirstByConversationIdOrderByIdDesc(Long conversationId);

    Optional<AssistantMessage> findByIdAndConversationId(Long id, Long conversationId);

    List<AssistantMessage> findByConversationIdAndConfirmation(Long conversationId, Confirmation confirmation);

    boolean existsByConversationIdAndConfirmationIn(Long conversationId, List<Confirmation> confirmations);

    /** Moves a confirmation from one state to the next; 0 when another request moved it first. */
    @Transactional
    @Modifying(clearAutomatically = true)
    @Query("update AssistantMessage m set m.confirmation = :to, m.updatedAt = :at, m.version = m.version + 1 "
            + "where m.id = :id and m.confirmation = :from")
    int moveConfirmation(@Param("id") Long id, @Param("from") Confirmation from, @Param("to") Confirmation to,
                         @Param("at") Instant at);

    boolean existsByConversationIdAndArgumentsIsNotNull(Long conversationId);

    @Transactional
    @Modifying
    @Query("delete from AssistantMessage m where m.conversationId = :conversationId")
    void deleteByConversation(@Param("conversationId") Long conversationId);
}
