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

/** A commit, branch or review of a linked repository that references exactly one story or one task. */
@Entity
@Table(name = "dev_link")
@Getter
@Setter
public class DevLink extends BaseEntity {

    public static final int MAX_KEY_LENGTH = 255;
    public static final int MAX_TITLE_LENGTH = 500;
    public static final int MAX_URL_LENGTH = 1000;
    public static final int MAX_AUTHOR_LENGTH = 255;

    @Column(name = "project_id", nullable = false)
    private Long projectId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "repository_id", nullable = false)
    private ScmRepository repository;

    @Column(name = "story_id")
    private Long storyId;

    @Column(name = "task_id")
    private Long taskId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private DevLinkKind kind;

    @Column(name = "external_key", nullable = false, length = MAX_KEY_LENGTH)
    private String externalKey;

    @Column(length = MAX_TITLE_LENGTH)
    private String title;

    @Column(length = MAX_URL_LENGTH)
    private String url;

    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private DevLinkState state;

    @Column(name = "author_name", length = MAX_AUTHOR_LENGTH)
    private String authorName;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_user_id")
    private User author;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    // REVIEW links only: the head commit, whose CI status the link shows.
    @Column(name = "head_sha", length = ScmCiStatus.MAX_SHA_LENGTH)
    private String headSha;
}
