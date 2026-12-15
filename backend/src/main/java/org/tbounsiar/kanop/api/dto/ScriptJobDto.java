// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScriptJob;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;

// The event payload stays internal: it may hold project data the admin page has no need for.
public record ScriptJobDto(Long id, String hook, String event, ScriptJobStatus status, int attempts,
                           Instant nextAttemptAt, String lastError, Instant createdAt) {

    public static ScriptJobDto of(ScriptJob job) {
        return new ScriptJobDto(job.getId(), job.getHookName(), job.getEvent(), job.getStatus(), job.getAttempts(),
                job.getNextAttemptAt(), job.getLastError(), job.getCreatedAt());
    }
}
