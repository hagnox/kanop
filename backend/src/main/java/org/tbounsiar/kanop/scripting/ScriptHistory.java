// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.api.repository.ScriptDeliveryRepository;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository;
import org.tbounsiar.kanop.api.repository.ScriptRunRepository;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.engine.ScriptResult;

// script_run rows are written in their own transaction: a sync hook that rejects rolls back the
// caller's transaction but its run stays in the history.
@Slf4j
@Component
@ConditionalOnScripting
public class ScriptHistory {

    public static final int MAX_ERROR = 1000;

    private final ScriptRunRepository runs;
    private final ScriptJobRepository jobs;
    private final ScriptDeliveryRepository deliveries;
    private final TransactionTemplate newTransaction;
    private final KanopProperties properties;
    private final Clock clock;

    public ScriptHistory(ScriptRunRepository runs, ScriptJobRepository jobs, ScriptDeliveryRepository deliveries,
                         PlatformTransactionManager transactions, KanopProperties properties, Clock clock) {
        this.runs = runs;
        this.jobs = jobs;
        this.deliveries = deliveries;
        this.newTransaction = new TransactionTemplate(transactions);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.properties = properties;
        this.clock = clock;
    }

    public ScriptRun record(ScriptKind kind, String name, ScriptRunStatus status, ScriptResult result, String trigger,
                            String runAs, Long jobId) {
        return record(kind, name, status, result, trigger, runAs, jobId, null);
    }

    public ScriptRun record(ScriptKind kind, String name, ScriptRunStatus status, ScriptResult result, String trigger,
                            String runAs, Long jobId, String caller) {
        return record(kind, name, status, result, trigger, runAs, jobId, caller, null);
    }

    // summary: counts only (mapping runs), never names or payloads. Returns the saved run, null when
    // it could not be recorded.
    public ScriptRun record(ScriptKind kind, String name, ScriptRunStatus status, ScriptResult result, String trigger,
                            String runAs, Long jobId, String caller, String summary) {
        ScriptRun run = new ScriptRun();
        run.setSummary(truncate(summary));
        run.setKind(kind);
        run.setName(name);
        run.setStatus(status);
        run.setStartedAt(result.startedAt());
        run.setDurationMs(result.durationMs());
        run.setTriggerEvent(trigger);
        run.setRunAs(runAs);
        run.setJobId(jobId);
        run.setCaller(caller);
        run.setError(result.failure() == null ? null : truncate(result.failure().reason() + ": "
                + result.failure().getMessage()));
        try {
            return newTransaction.execute(transaction -> runs.save(run));
        } catch (RuntimeException exception) {
            log.warn("Script run of {} not recorded: {}", name, exception.getClass().getSimpleName());
            return null;
        }
    }

    public int purge() {
        Instant now = Instant.now(clock);
        Instant before = now.minus(Duration.ofDays(properties.scripting().historyDays()));
        Instant deliveredBefore = now.minus(Duration.ofDays(properties.scripting().deliveryRetentionDays()));
        Integer removed = newTransaction.execute(transaction -> runs.deleteStartedBefore(before)
                + jobs.deleteFinishedBefore(before) + deliveries.deleteReceivedBefore(deliveredBefore));
        return removed == null ? 0 : removed;
    }

    public static String truncate(String text) {
        if (text == null) {
            return null;
        }
        return text.length() <= MAX_ERROR ? text : text.substring(0, MAX_ERROR - 1) + "…";
    }
}
