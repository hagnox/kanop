// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "sprint_snapshot")
@Getter
@Setter
public class SprintSnapshot extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sprint_id", nullable = false)
    private Sprint sprint;

    @Column(name = "snapshot_date", nullable = false)
    private LocalDate snapshotDate;

    @Column(name = "remaining_hours", nullable = false, precision = 10, scale = 2)
    private BigDecimal remainingHours = BigDecimal.ZERO;

    @Column(name = "spent_hours", nullable = false, precision = 10, scale = 2)
    private BigDecimal spentHours = BigDecimal.ZERO;

    @Column(name = "task_count", nullable = false)
    private int taskCount;

    @Column(name = "done_task_count", nullable = false)
    private int doneTaskCount;

    @Column(name = "story_count", nullable = false)
    private int storyCount;

    @Column(name = "done_story_count", nullable = false)
    private int doneStoryCount;

    @Column(name = "total_points", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalPoints = BigDecimal.ZERO;

    @Column(name = "done_points", nullable = false, precision = 10, scale = 2)
    private BigDecimal donePoints = BigDecimal.ZERO;

    @Column(name = "release_scope_points", nullable = false, precision = 10, scale = 2)
    private BigDecimal releaseScopePoints = BigDecimal.ZERO;
}
