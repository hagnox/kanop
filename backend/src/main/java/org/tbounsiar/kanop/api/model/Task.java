// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

@Entity
@Table(name = "task")
@Getter
@Setter
public class Task extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Column(nullable = false)
    private int uid;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sprint_id")
    private Sprint sprint;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "story_id")
    private Story story;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private TaskType type = TaskType.STORY;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private TaskState state = TaskState.TODO;

    @Column(nullable = false, name = "rank")
    private int rank;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 3000)
    private String description;

    @Column(length = 5000)
    private String notes;

    @Column(precision = 8, scale = 2)
    private BigDecimal estimation;

    @Column(name = "initial_estimation", precision = 8, scale = 2)
    private BigDecimal initialEstimation;

    @Column(precision = 8, scale = 2)
    private BigDecimal spent;

    @Column(nullable = false)
    private boolean blocked;

    @Column(length = 7)
    private String color;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "responsible_id")
    private User responsible;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "creator_id", nullable = false)
    private User creator;

    @Column(name = "in_progress_at")
    private Instant inProgressAt;

    @Column(name = "done_at")
    private Instant doneAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "column_id")
    private BoardColumn boardColumn;

    // Repository of the template task this task was generated from (branch creation target).
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "repository_id")
    private ScmRepository repository;

    @ManyToMany
    @JoinTable(name = "task_tag", joinColumns = @JoinColumn(name = "task_id"),
            inverseJoinColumns = @JoinColumn(name = "tag_id"))
    @BatchSize(size = 100)
    private Set<Tag> tags = new LinkedHashSet<>();
}
