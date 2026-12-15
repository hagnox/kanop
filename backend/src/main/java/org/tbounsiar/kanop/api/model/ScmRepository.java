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
@Table(name = "scm_repository")
@Getter
@Setter
public class ScmRepository extends BaseEntity {

    public static final int MAX_PATH_LENGTH = 500;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "connection_id", nullable = false)
    private ScmConnection connection;

    @Column(name = "full_path", nullable = false, length = MAX_PATH_LENGTH)
    private String fullPath;

    @Column(name = "external_id", length = 100)
    private String externalId;

    @Column(name = "default_branch", length = 255)
    private String defaultBranch;

    @Column(name = "web_url", length = 1000)
    private String webUrl;

    /** Who turned the issue sync on; forge issue events act as this user. Null while the sync is off. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "issue_sync_by_id")
    private User issueSyncBy;

    @Column(name = "issue_sync_since")
    private Instant issueSyncSince;
}
