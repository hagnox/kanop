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

/**
 * A tag of a linked repository: linked to the release its name designates under the project's release tag
 * pattern, or kept without release (bounded per repository) until such a release is created or renamed.
 */
@Entity
@Table(name = "scm_release_tag")
@Getter
@Setter
public class ScmReleaseTag extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "release_id")
    private Release release;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "repository_id", nullable = false)
    private ScmRepository repository;

    @Column(nullable = false, length = DevLink.MAX_KEY_LENGTH)
    private String name;

    @Column(length = ScmCiStatus.MAX_SHA_LENGTH)
    private String sha;

    @Column(length = DevLink.MAX_URL_LENGTH)
    private String url;

    @Column(name = "tagged_at", nullable = false)
    private Instant taggedAt;
}
