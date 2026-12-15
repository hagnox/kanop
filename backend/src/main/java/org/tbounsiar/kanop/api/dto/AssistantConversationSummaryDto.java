// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.AssistantConversation;

public record AssistantConversationSummaryDto(Long id, String title, Long projectId, Instant createdAt,
                                              Instant updatedAt) {

    public static AssistantConversationSummaryDto of(AssistantConversation conversation) {
        return new AssistantConversationSummaryDto(conversation.getId(), conversation.getTitle(),
                conversation.getProjectId(), conversation.getCreatedAt(), conversation.getUpdatedAt());
    }
}
