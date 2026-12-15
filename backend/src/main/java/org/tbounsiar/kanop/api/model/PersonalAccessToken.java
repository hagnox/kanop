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
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import lombok.Getter;
import lombok.Setter;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.auth.token.TokenLimits;

@Entity
@Table(name = "personal_access_token")
@Getter
@Setter
public class PersonalAccessToken extends BaseEntity {

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Column(nullable = false, updatable = false, length = 64)
    private String jti;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false)
    private String scopes;

    @Column(name = "expires_at", nullable = false, updatable = false)
    private Instant expiresAt;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    @Column(name = "revoked_at")
    private Instant revokedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "access_level", nullable = false, updatable = false, length = 5)
    private TokenLevel level = TokenLevel.WRITE;

    @Column(name = "projects_limited", nullable = false, updatable = false)
    private boolean projectsLimited;

    // Read on every authenticated request: a handful of ids at most.
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "personal_access_token_project", joinColumns = @JoinColumn(name = "token_id"))
    @Column(name = "project_id", nullable = false)
    private Set<Long> projectIds = new HashSet<>();

    public TokenLimits limits() {
        return new TokenLimits(level, projectsLimited ? projectIds : null);
    }
}
