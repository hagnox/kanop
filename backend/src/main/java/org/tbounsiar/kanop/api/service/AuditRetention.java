// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditSettings;
import org.tbounsiar.kanop.api.repository.AuditEventRepository;
import org.tbounsiar.kanop.api.repository.AuditSettingsRepository;
import org.tbounsiar.kanop.common.BackgroundPoller;

/**
 * How long the audit trail is kept, and the hourly purge of older events. A background
 * job and a store for {@link AdminAuditService}, not called by users.
 */
@Slf4j
@Component
public class AuditRetention {

    private static final Duration INTERVAL = Duration.ofHours(1);
    private static final int PURGE_BATCH = 1000;

    private final AuditSettingsRepository settings;
    private final AuditEventRepository events;
    private final AuditTrail auditTrail;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final BackgroundPoller poller = new BackgroundPoller("kanop-audit-purge", this::purge);

    public AuditRetention(AuditSettingsRepository settings, AuditEventRepository events, AuditTrail auditTrail,
                          PlatformTransactionManager transactionManager, Clock clock) {
        this.settings = settings;
        this.events = events;
        this.auditTrail = auditTrail;
        this.transaction = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    @PostConstruct
    void start() {
        poller.start(INTERVAL);
        // A first purge now: an instance restarted more often than hourly would otherwise never purge.
        poller.wakeUp();
    }

    @PreDestroy
    void stop() throws InterruptedException {
        poller.stop();
    }

    public int days() {
        return settings.findFirstByOrderByIdAsc().map(AuditSettings::getRetentionDays).orElse(AuditSettings.DEFAULT_RETENTION_DAYS);
    }

    /** Saves the retention in the caller's transaction. */
    void setDays(int days) {
        AuditSettings row = settings.findFirstByOrderByIdAsc().orElseGet(AuditSettings::new);
        row.setRetentionDays(days);
        settings.save(row);
    }

    /** Deletes in short transactions, so that a first purge of a large trail does not lock the table for long. */
    public void purge() {
        Instant before = clock.instant().minus(Duration.ofDays(days()));
        int deleted = 0;
        int batch;
        do {
            batch = transaction.execute(status -> {
                List<Long> ids = events.findIdsOlderThan(before, PageRequest.of(0, PURGE_BATCH));
                return ids.isEmpty() ? 0 : events.deleteByIds(ids);
            });
            deleted += batch;
        } while (batch == PURGE_BATCH);
        if (deleted > 0) {
            auditTrail.record(AuditAction.AUDIT_PURGED, AuditTarget.NONE, deleted + " events before " + before);
            log.info("{} audit event(s) older than {} deleted", deleted, before);
        }
    }
}
