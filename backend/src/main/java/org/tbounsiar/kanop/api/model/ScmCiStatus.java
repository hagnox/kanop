// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/**
 * The latest CI result of one source for a commit: a GitHub status context, a GitHub check suite app, or
 * the GitLab pipelines. runId (GitLab pipeline id) or reportedAt (forge time) orders the results of a
 * source, so a delivery received late never replaces a newer one.
 */
@Entity
@Table(name = "scm_ci_status")
@Getter
@Setter
public class ScmCiStatus extends BaseEntity {

    public static final int MAX_SHA_LENGTH = 64;
    public static final int MAX_SOURCE_LENGTH = 100;

    @Column(name = "repository_id", nullable = false)
    private Long repositoryId;

    @Column(nullable = false, length = MAX_SHA_LENGTH)
    private String sha;

    @Column(nullable = false, length = MAX_SOURCE_LENGTH)
    private String source;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private CiStatus status;

    @Column(length = DevLink.MAX_URL_LENGTH)
    private String url;

    @Column(name = "run_id")
    private Long runId;

    @Column(name = "reported_at")
    private Instant reportedAt;
}
