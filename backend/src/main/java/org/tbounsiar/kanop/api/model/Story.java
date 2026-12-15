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
@Table(name = "story")
@Getter
@Setter
public class Story extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Column(nullable = false)
    private int uid;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 3000)
    private String description;

    @Column(length = 5000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private StoryType type = StoryType.USER_STORY;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private StoryState state = StoryState.SUGGESTED;

    @Column(nullable = false, name = "rank")
    private int rank;

    @Column(precision = 5, scale = 2)
    private BigDecimal effort;

    @Column(name = "business_value", nullable = false)
    private int businessValue;

    private String origin;

    @Column(name = "affect_version", length = 100)
    private String affectVersion;

    @Column(length = 7)
    private String color;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "creator_id")
    private User creator;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "feature_id")
    private Feature feature;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sprint_id")
    private Sprint sprint;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "depends_on_id")
    private Story dependsOn;

    @Column(name = "suggested_at")
    private Instant suggestedAt;

    @Column(name = "accepted_at")
    private Instant acceptedAt;

    @Column(name = "estimated_at")
    private Instant estimatedAt;

    @Column(name = "planned_at")
    private Instant plannedAt;

    @Column(name = "in_progress_at")
    private Instant inProgressAt;

    @Column(name = "done_at")
    private Instant doneAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "kanban_column_id")
    private BoardColumn kanbanColumn;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "template_id")
    private StoryTemplate template;

    @Column(name = "kanban_rank", nullable = false)
    private int kanbanRank;

    @ManyToMany
    @JoinTable(name = "story_tag", joinColumns = @JoinColumn(name = "story_id"),
            inverseJoinColumns = @JoinColumn(name = "tag_id"))
    @BatchSize(size = 100)
    private Set<Tag> tags = new LinkedHashSet<>();

    @ManyToMany
    @JoinTable(name = "story_actor", joinColumns = @JoinColumn(name = "story_id"),
            inverseJoinColumns = @JoinColumn(name = "actor_id"))
    @BatchSize(size = 100)
    private Set<Actor> actors = new LinkedHashSet<>();
}
