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
 * One accepted webhook delivery: idempotence key (connection, delivery id) and outbox row holding the
 * normalized event until it is processed. The payload is cleared once the delivery is done.
 */
@Entity
@Table(name = "scm_delivery")
@Getter
@Setter
public class ScmDelivery extends BaseEntity {

    public static final int MAX_DELIVERY_ID_LENGTH = 255;

    @Column(name = "connection_id", nullable = false)
    private Long connectionId;

    /** Null for a recorded delivery of an event Kanop does not use (status DONE, no payload). */
    @Column(name = "repository_id")
    private Long repositoryId;

    @Column(name = "delivery_id", nullable = false, length = MAX_DELIVERY_ID_LENGTH)
    private String deliveryId;

    @Column(name = "event_type", nullable = false, length = 16)
    private String eventType;

    @Column(columnDefinition = "text")
    private String payload;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ScmDeliveryStatus status;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "locked_at")
    private Instant lockedAt;

    @Column(name = "last_error", length = 1000)
    private String lastError;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt;
}
