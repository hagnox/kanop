// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.AssistantConversation;

public interface AssistantConversationRepository extends JpaRepository<AssistantConversation, Long> {

    List<AssistantConversation> findByUserIdOrderByUpdatedAtDescIdDesc(Long userId);

    Optional<AssistantConversation> findByIdAndUserId(Long id, Long userId);
}
