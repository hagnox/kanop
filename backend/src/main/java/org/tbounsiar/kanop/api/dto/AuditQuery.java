// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.LocalDate;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditOutcome;

/** Filters of the audit trail; every one is optional, the dates are inclusive days of the server's zone. */
public record AuditQuery(LocalDate from, LocalDate to, String actor, AuditAction action, AuditOutcome outcome) {
}
