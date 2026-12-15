// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "comment")
@Getter
@Setter
public class Comment extends BaseEntity {

    // The container: a project, or the documentation space of the commented page.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id")
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "space_id")
    private DocSpace space;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "story_id")
    private Story story;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "task_id")
    private Task task;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "feature_id")
    private Feature feature;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "doc_page_id")
    private DocPage docPage;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    @Column(nullable = false, length = 5000)
    private String body;

    @Column(name = "edited_at")
    private Instant editedAt;

    public CommentTargetType getTargetType() {
        if (story != null) {
            return CommentTargetType.STORY;
        }
        if (task != null) {
            return CommentTargetType.TASK;
        }
        return docPage != null ? CommentTargetType.DOC_PAGE : CommentTargetType.FEATURE;
    }

    public Long getTargetId() {
        return switch (getTargetType()) {
            case STORY -> story.getId();
            case TASK -> task.getId();
            case FEATURE -> feature.getId();
            case DOC_PAGE -> docPage.getId();
        };
    }
}
