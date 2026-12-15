// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/**
 * One invitation link sent by a user. Kept apart from the invitations, which are replaced and revoked, so that the
 * hourly cap counts every link sent.
 */
@Entity
@Table(name = "invitation_send")
@Getter
@Setter
public class InvitationSend {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Column(name = "sent_at", nullable = false, updatable = false)
    private Instant sentAt;
}
