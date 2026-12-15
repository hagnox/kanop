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

/** An invitation of an e-mail address to a project (projectRole), a team (teamRole) or a portfolio (portfolioRole). */
@Entity
@Table(name = "invitation")
@Getter
@Setter
public class Invitation extends BaseEntity {

    @Column(nullable = false)
    private String email;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id")
    private Project project;

    @Enumerated(EnumType.STRING)
    @Column(name = "project_role", length = 32)
    private ProjectRole projectRole;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "team_id")
    private Team team;

    @Enumerated(EnumType.STRING)
    @Column(name = "team_role", length = 32)
    private TeamRole teamRole;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "portfolio_id")
    private Portfolio portfolio;

    @Enumerated(EnumType.STRING)
    @Column(name = "portfolio_role", length = 32)
    private PortfolioRole portfolioRole;

    @Column(name = "token_hash", nullable = false, length = 64)
    private String tokenHash;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invited_by_id")
    private User invitedBy;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    /** The link was mailed to the address, rather than shown to the inviter to hand over. */
    @Column(nullable = false)
    private boolean mailed;

    public boolean isExpired(Instant now) {
        return !expiresAt.isAfter(now);
    }

    public String role() {
        if (project != null) {
            return projectRole.name();
        }
        return team != null ? teamRole.name() : portfolioRole.name();
    }
}
