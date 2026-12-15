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
import org.tbounsiar.kanop.api.event.ChangeSource;

@Entity
@Table(name = "audit_event")
@Getter
@Setter
public class AuditEvent extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_LABEL_LENGTH = 200;
    public static final int MAX_DETAIL_LENGTH = 500;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_name", length = MAX_NAME_LENGTH)
    private String actorName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private AuditAction action;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private AuditOutcome outcome;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_type", length = 16)
    private AuditTargetType targetType;

    @Column(name = "target_id")
    private Long targetId;

    @Column(name = "target_label", length = MAX_LABEL_LENGTH)
    private String targetLabel;

    @Column(length = MAX_DETAIL_LENGTH)
    private String detail;

    @Column(name = "ip_address", length = 45)
    private String ipAddress;

    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private ChangeSource source;
}
