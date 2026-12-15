// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.event.ChangeSource;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditEvent;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.model.AuditTargetType;

public record AuditEventDto(Long id, Instant occurredAt, Long actorId, String actorName, AuditAction action,
                            AuditOutcome outcome, AuditTargetType targetType, Long targetId, String targetLabel,
                            String detail, String ipAddress, ChangeSource source) {

    public static AuditEventDto of(AuditEvent event) {
        return new AuditEventDto(event.getId(), event.getOccurredAt(), event.getActorId(), event.getActorName(),
                event.getAction(), event.getOutcome(), event.getTargetType(), event.getTargetId(),
                event.getTargetLabel(), event.getDetail(), event.getIpAddress(), event.getSource());
    }
}
