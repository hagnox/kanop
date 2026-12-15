// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.LinkedHashSet;
import java.util.Set;
import lombok.Getter;
import lombok.Setter;

/** A backlog filter saved under a name: private to its owner, or shared with every reader of the project. */
@Entity
@Table(name = "saved_filter")
@Getter
@Setter
public class SavedFilter extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_SEARCH_LENGTH = 200;
    public static final int MAX_CREATORS = 50;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @Column(nullable = false)
    private boolean shared;

    @Column(length = MAX_SEARCH_LENGTH)
    private String search;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "feature_id")
    private Feature feature;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "actor_id")
    private Actor actor;

    @Enumerated(EnumType.STRING)
    @Column(name = "story_type", length = 16)
    private StoryType storyType;

    @Column(length = Tags.MAX_LENGTH)
    private String tag;

    @ElementCollection
    @CollectionTable(name = "saved_filter_creator", joinColumns = @JoinColumn(name = "filter_id"))
    @Column(name = "user_id", nullable = false)
    private Set<Long> creatorIds = new LinkedHashSet<>();
}
