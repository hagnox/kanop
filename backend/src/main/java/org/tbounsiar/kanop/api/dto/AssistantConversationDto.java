// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;

public record AssistantConversationDto(Long id, String title, Long projectId, Long sprintId, Instant createdAt,
                                       Instant updatedAt, List<AssistantMessageDto> messages) {

    @Override
    public String toString() {
        return "AssistantConversationDto[id=" + id + "]";
    }
}
