// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** timeZone is the project's own zone or null; effectiveTimeZone is the zone its reports use. */
public record ProjectPreferencesDto(boolean noEstimation, boolean autoDoneStory, boolean assignOnCreateTask,
                                    boolean assignOnBeginTask, int urgentTaskLimit, int sprintDurationDays,
                                    String timeZone, String effectiveTimeZone, boolean displayUrgentTasks,
                                    boolean displayRecurrentTasks) {
}
