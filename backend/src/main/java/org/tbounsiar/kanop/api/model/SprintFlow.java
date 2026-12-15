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
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** Story counts of the whole project per state when a sprint starts or closes (cumulative flow). */
@Entity
@Table(name = "sprint_flow")
@Getter
@Setter
public class SprintFlow extends BaseEntity {

    public enum Kind { ACTIVATION, CLOSE }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sprint_id", nullable = false)
    private Sprint sprint;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Kind kind;

    @Column(name = "taken_at", nullable = false)
    private Instant takenAt;

    @Column(nullable = false)
    private int suggested;

    @Column(nullable = false)
    private int accepted;

    @Column(nullable = false)
    private int estimated;

    @Column(nullable = false)
    private int planned;

    @Column(name = "in_progress", nullable = false)
    private int inProgress;

    @Column(nullable = false)
    private int done;
}
