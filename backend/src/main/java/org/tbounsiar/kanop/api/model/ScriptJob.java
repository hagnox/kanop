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
@Table(name = "script_job")
@Getter
@Setter
public class ScriptJob extends BaseEntity {

    @Column(name = "hook_name", nullable = false, length = 64)
    private String hookName;

    @Column(nullable = false, length = 64)
    private String event;

    @Column(name = "project_id")
    private Long projectId;

    @Column(nullable = false, columnDefinition = "text")
    private String payload;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ScriptJobStatus status;

    @Column(nullable = false)
    private int attempts;

    @Column(nullable = false)
    private int depth;

    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;

    @Column(name = "locked_at")
    private Instant lockedAt;

    @Column(name = "last_error", length = 1000)
    private String lastError;
}
