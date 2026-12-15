// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;

public record ScriptRunDto(Long id, ScriptKind kind, String name, String trigger, ScriptRunStatus status,
                           Instant startedAt, long durationMs, String runAs, String caller, String error,
                           String summary) {

    public static ScriptRunDto of(ScriptRun run) {
        return new ScriptRunDto(run.getId(), run.getKind(), run.getName(), run.getTriggerEvent(), run.getStatus(),
                run.getStartedAt(), run.getDurationMs(), run.getRunAs(), run.getCaller(), run.getError(),
                run.getSummary());
    }
}
