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

@Entity
@Table(name = "script_run")
@Getter
@Setter
public class ScriptRun extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ScriptKind kind;

    @Column(nullable = false, length = 64)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ScriptRunStatus status;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "duration_ms", nullable = false)
    private long durationMs;

    @Column(name = "trigger_event", length = 128)
    private String triggerEvent;

    @Column(name = "run_as", length = 100)
    private String runAs;

    // Who called an endpoint: user id, "signature" (hmac) or "secret" (bearer-secret).
    @Column(length = 100)
    private String caller;

    @Column(name = "job_id")
    private Long jobId;

    @Column(length = 1000)
    private String error;

    @Column(length = 1000)
    private String summary;
}
