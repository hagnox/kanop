// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * A file attached to one work item: a story, a task, a feature, a release or a sprint. The bytes are in
 * {@link ItemAttachmentContent}; {@code sha256} is their hex digest, {@code size} their length and
 * {@code contentType} the type read from them.
 */
@Entity
@Table(name = "item_attachment")
@Getter
@Setter
public class ItemAttachment extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 255;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false, updatable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "story_id", updatable = false)
    private Story story;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "task_id", updatable = false)
    private Task task;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "feature_id", updatable = false)
    private Feature feature;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "release_id", updatable = false)
    private Release release;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sprint_id", updatable = false)
    private Sprint sprint;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @Column(name = "content_type", nullable = false, length = 100)
    private String contentType;

    @Column(nullable = false)
    private int size;

    @Column(nullable = false, length = 64)
    private String sha256;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_id")
    private User createdBy;

    /** Whose storage the file counts against (limit per user): the uploader, or the importer of its project. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "charged_to_id")
    private User chargedTo;

    public AttachmentTargetType getTargetType() {
        if (story != null) {
            return AttachmentTargetType.STORY;
        }
        if (task != null) {
            return AttachmentTargetType.TASK;
        }
        if (feature != null) {
            return AttachmentTargetType.FEATURE;
        }
        return release != null ? AttachmentTargetType.RELEASE : AttachmentTargetType.SPRINT;
    }

    public Long getTargetId() {
        return switch (getTargetType()) {
            case STORY -> story.getId();
            case TASK -> task.getId();
            case FEATURE -> feature.getId();
            case RELEASE -> release.getId();
            case SPRINT -> sprint.getId();
        };
    }
}
