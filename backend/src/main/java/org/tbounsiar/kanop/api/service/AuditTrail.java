// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.ChangeSource;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditEvent;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.repository.AuditEventRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.common.net.ClientAddress;

/**
 * Writes the instance audit trail, in the transaction of the audited change when there is one. Callers pass names and labels only, never a secret, a token value or a request body.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AuditTrail {

    private final AuditEventRepository repository;
    private final Clock clock;

    public void record(AuditAction action, AuditTarget target, String detail) {
        KanopPrincipal actor = CurrentUser.get().orElse(null);
        write(action, AuditOutcome.SUCCESS, actor == null ? null : actor.id(),
                actor == null ? null : actor.getUsername(), target, detail);
    }

    public void record(AuditAction action, AuditTarget target) {
        record(action, target, null);
    }

    public void recordAs(KanopPrincipal actor, AuditAction action, AuditOutcome outcome, String detail) {
        writeOutsideChange(action, outcome, actor.id(), actor.getUsername(), detail);
    }

    public void recordFailedSignIn(String typedName, String detail) {
        writeOutsideChange(AuditAction.SIGN_IN, AuditOutcome.FAILURE, null, typedName, detail);
    }

    // Sign-in and sign-out are not a change of their own: a failed write must not turn the answer into a 500
    // (the session is already set up, or the client would lose its 401 and Retry-After).
    private void writeOutsideChange(AuditAction action, AuditOutcome outcome, Long actorId, String actorName,
                                    String detail) {
        try {
            write(action, outcome, actorId, actorName, AuditTarget.NONE, detail);
        } catch (RuntimeException exception) {
            log.warn("Audit event {} not recorded: {}", action, exception.getClass().getSimpleName());
        }
    }

    private void write(AuditAction action, AuditOutcome outcome, Long actorId, String actorName,
                       AuditTarget target, String detail) {
        AuditEvent event = new AuditEvent();
        event.setOccurredAt(Instant.now(clock));
        event.setActorId(actorId);
        event.setActorName(cut(actorName, AuditEvent.MAX_NAME_LENGTH));
        event.setAction(action);
        event.setOutcome(outcome);
        event.setTargetType(target.type());
        event.setTargetId(target.id());
        event.setTargetLabel(cut(target.label(), AuditEvent.MAX_LABEL_LENGTH));
        event.setDetail(cut(detail, AuditEvent.MAX_DETAIL_LENGTH));
        event.setIpAddress(ClientAddress.current());
        event.setSource(ChangeSource.current());
        repository.save(event);
    }

    private static String cut(String value, int max) {
        return value == null || value.length() <= max ? value : value.substring(0, max - 1) + "…";
    }
}
