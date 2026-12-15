// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.DynamicUpdate;

// Dynamic updates: an edit writes only the columns it changed, so it never writes back a stale copy of the last
// login time, which UserRepository changes without bumping the version.
@Entity
@Table(name = "app_user")
@DynamicUpdate
@Getter
@Setter
public class User extends BaseEntity {

    @Column(nullable = false, length = 100)
    private String username;

    @Column(nullable = false)
    private String email;

    // Asked for by the user, applied once the link mailed to it is followed; the e-mail stays in use until then.
    @Column(name = "pending_email")
    private String pendingEmail;

    // Set by directory provisioning (SCIM); Okta never sends one, so it does not tell a managed account.
    @Column(name = "external_id")
    private String externalId;

    // The directory created or adopted the account: only then may SCIM change its e-mail or its state.
    @Column(nullable = false)
    private boolean provisioned;

    @Column(name = "password_hash")
    private String passwordHash;

    @Column(name = "first_name", nullable = false, length = 100)
    private String firstName;

    @Column(name = "last_name", nullable = false, length = 100)
    private String lastName;

    @Column(nullable = false)
    private boolean admin;

    @Column(nullable = false)
    private boolean enabled = true;

    // Self-registered and its e-mail link not followed yet: the account cannot sign in.
    @Column(name = "registration_pending", nullable = false)
    private boolean registrationPending;

    /** Enabled and done with its registration: it can sign in, be found and be given a role. */
    public boolean isActive() {
        return enabled && !registrationPending;
    }

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    @Column(name = "email_notifications", nullable = false)
    private boolean emailNotifications = true;

    @Column(nullable = false, length = 8)
    private String language = "en";

    @Column(name = "activities_read_at", nullable = false)
    private Instant activitiesReadAt = Instant.now();

    @Column(name = "photo_hash", length = 64)
    private String photoHash;
}
