// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.Map;
import org.tbounsiar.kanop.api.model.AssistantMessage.Confirmation;
import org.tbounsiar.kanop.api.model.AssistantMessage.Role;

/**
 * One message. TOOL messages carry the tool, its result (content) and whether it failed; a write also carries the
 * arguments it runs with (the change asked for), the item as it was before (JSON text, when it could be read) and its
 * confirmation state.
 */
public record AssistantMessageDto(Long id, Role role, String content, String toolName, boolean toolError,
                                  Map<String, Object> arguments, String before, Confirmation confirmation,
                                  Instant createdAt) {

    @Override
    public String toString() {
        return "AssistantMessageDto[id=" + id + ", role=" + role + "]";
    }
}
