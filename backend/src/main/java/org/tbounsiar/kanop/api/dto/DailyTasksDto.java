// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/**
 * The current user's tasks of the sprint in progress for a daily meeting: in progress (not blocked), blocked,
 * done in the last days, and to do (not blocked). No sprint in progress: a null sprint and empty lists.
 */
public record DailyTasksDto(Long sprintId, int days, List<TaskDto> inProgress, List<TaskDto> blocked,
                            List<TaskDto> done, List<TaskDto> todo) {
}
