// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import org.tbounsiar.kanop.api.model.TaskState;

public record TaskStateChangedEvent(Long taskId, Long projectId, TaskState from, TaskState to, Long actorId,
                                    StateChangeCause cause) {
}
