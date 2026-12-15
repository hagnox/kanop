// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/**
 * A linked commit of a repository whose forge is polled for commit statuses: when Kanop enrolled it (the poll
 * window counts from there), when it is due next, how many times it was read, and whether the forge no longer
 * knows it (then it is never read again).
 */
@Entity
@Table(name = "scm_ci_poll")
@Getter
@Setter
public class ScmCiPoll extends BaseEntity {

    @Column(name = "repository_id", nullable = false)
    private Long repositoryId;

    @Column(nullable = false, length = ScmCiStatus.MAX_SHA_LENGTH)
    private String sha;

    @Column(name = "enrolled_at", nullable = false)
    private Instant enrolledAt;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "next_poll_at", nullable = false)
    private Instant nextPollAt;

    @Column(nullable = false)
    private boolean finished;
}
