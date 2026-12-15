// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/**
 * Partial update: a null field keeps its value. urgentTaskLimit 0 = no limit. timeZone is an IANA zone id
 * (Europe/Paris); an empty string goes back to the server's zone.
 */
public record ProjectPreferencesRequest(Boolean noEstimation, Boolean autoDoneStory, Boolean assignOnCreateTask,
                                        Boolean assignOnBeginTask, @Min(0) @Max(100) Integer urgentTaskLimit,
                                        @Min(1) @Max(60) Integer sprintDurationDays, @Size(max = 64) String timeZone,
                                        Boolean displayUrgentTasks, Boolean displayRecurrentTasks) {
}
