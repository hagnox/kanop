// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * A message to the assistant and the page it was written on: the tools act on projectId, sprintId is only shown to
 * the model. Without a project the assistant has no tools.
 */
public record AssistantMessageRequest(
        @NotBlank @Size(max = MAX_CONTENT_LENGTH) String content,
        Long projectId,
        Long sprintId) {

    public static final int MAX_CONTENT_LENGTH = 4000;

    // What the user writes stays out of the logs.
    @Override
    public String toString() {
        return "AssistantMessageRequest[projectId=" + projectId + ", sprintId=" + sprintId + "]";
    }
}
