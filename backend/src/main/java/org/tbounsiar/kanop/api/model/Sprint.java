// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "sprint")
@Getter
@Setter
public class Sprint extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "release_id", nullable = false)
    private Release release;

    @Column(name = "project_id", nullable = false, updatable = false)
    private Long projectId;

    /** Rank inside the release. */
    @Column(name = "order_number", nullable = false)
    private int orderNumber;

    /** Number in the project ("Sprint 7", S7), never reused. */
    @Column(nullable = false, updatable = false)
    private int number;

    @Column(columnDefinition = "text")
    private String goal;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date", nullable = false)
    private LocalDate endDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private TimeboxState state = TimeboxState.WAIT;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal velocity = BigDecimal.ZERO;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal capacity = BigDecimal.ZERO;

    @Column(name = "initial_remaining_time", precision = 8, scale = 2)
    private BigDecimal initialRemainingTime;

    @Column(name = "delivered_version", length = 100)
    private String deliveredVersion;

    @Column(columnDefinition = "text")
    private String retrospective;

    @Column(name = "done_definition", columnDefinition = "text")
    private String doneDefinition;

    @Column(name = "in_progress_at")
    private Instant inProgressAt;

    @Column(name = "done_at")
    private Instant doneAt;
}
