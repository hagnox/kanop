// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * Preferences of a project; a project without a row uses these defaults. timeZone null = the server's reports
 * time zone.
 */
@Entity
@Table(name = "project_preferences")
@Getter
@Setter
public class ProjectPreferences extends BaseEntity {

    public static final int DEFAULT_SPRINT_DURATION_DAYS = 14;

    @Column(name = "project_id", nullable = false, unique = true)
    private Long projectId;

    @Column(name = "no_estimation", nullable = false)
    private boolean noEstimation;

    @Column(name = "auto_done_story", nullable = false)
    private boolean autoDoneStory = true;

    @Column(name = "assign_on_create_task", nullable = false)
    private boolean assignOnCreateTask;

    @Column(name = "assign_on_begin_task", nullable = false)
    private boolean assignOnBeginTask = true;

    @Column(name = "urgent_task_limit", nullable = false)
    private int urgentTaskLimit;

    @Column(name = "sprint_duration_days", nullable = false)
    private int sprintDurationDays = DEFAULT_SPRINT_DURATION_DAYS;

    @Column(name = "time_zone", length = 64)
    private String timeZone;

    @Column(name = "display_urgent_tasks", nullable = false)
    private boolean displayUrgentTasks = true;

    @Column(name = "display_recurrent_tasks", nullable = false)
    private boolean displayRecurrentTasks = true;
}
