// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.hook;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScriptJob;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository.DueJob;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.config.HookDefinition;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import org.tbounsiar.kanop.scripting.engine.ScriptInvocation;
import org.tbounsiar.kanop.scripting.engine.ScriptResult;
import org.tbounsiar.kanop.scripting.engine.ScriptRunner;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

// Polls script_job and hands due async hooks to a small pool of workers (kanop.scripting.workers).
// At most kanop.scripting.jobs-per-project jobs of one project run at once, counted over every
// instance, so a project flooding the queue keeps its lane and the other projects still get theirs.
// A job is claimed with a conditional update, so several Kanop instances never run the same job twice.
@Slf4j
@Component
@ConditionalOnScripting
public class HookJobWorker implements DisposableBean {

    private static final List<ScriptJobStatus> DUE = List.of(ScriptJobStatus.PENDING, ScriptJobStatus.FAILED);
    private static final List<ScriptJobStatus> RETRYABLE = List.of(ScriptJobStatus.FAILED, ScriptJobStatus.DEAD);
    private static final List<Long> NO_PROJECT = List.of(-1L);
    private static final Duration MAX_BACKOFF = Duration.ofHours(1);
    private static final Duration PURGE_EVERY = Duration.ofHours(1);
    private static final Duration BUSY_DELAY = Duration.ofSeconds(1);

    private final ScriptJobRepository jobs;
    private final ScriptRegistry registry;
    private final ScriptRunner runner;
    private final ScriptHistory history;
    private final HookScope scope;
    private final JsonMapper jsonMapper;
    private final TransactionTemplate transaction;
    private final KanopProperties.Scripting settings;
    private final Clock clock;
    private final BackgroundPoller poller = new BackgroundPoller("kanop-script-jobs", this::poll);
    private final Semaphore freeWorkers;
    private final ExecutorService workers;
    private volatile Instant lastPurge = Instant.EPOCH;

    public HookJobWorker(ScriptJobRepository jobs, ScriptRegistry registry, ScriptRunner runner, ScriptHistory history,
                         HookScope scope, JsonMapper jsonMapper, PlatformTransactionManager transactions,
                         KanopProperties properties, Clock clock) {
        this.jobs = jobs;
        this.registry = registry;
        this.runner = runner;
        this.history = history;
        this.scope = scope;
        this.jsonMapper = jsonMapper;
        this.transaction = new TransactionTemplate(transactions);
        this.settings = properties.scripting();
        this.clock = clock;
        this.freeWorkers = new Semaphore(settings.workers());
        AtomicInteger number = new AtomicInteger();
        this.workers = Executors.newFixedThreadPool(settings.workers(), runnable -> {
            Thread thread = new Thread(runnable, "kanop-script-job-" + number.incrementAndGet());
            thread.setDaemon(true);
            return thread;
        });
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        poller.start(settings.pollInterval());
    }

    public void wakeUp() {
        poller.wakeUp();
    }

    // Puts a FAILED or DEAD job back in the queue with a fresh attempt count. The conditional update
    // never touches a job the poller has claimed meanwhile. Returns the job as requeued, empty when it
    // does not exist; throws INVALID_JOB_STATE for a job in another state.
    public Optional<ScriptJob> retry(Long id) {
        Optional<ScriptJob> job = transaction.execute(status -> {
            if (jobs.requeue(id, RETRYABLE, Instant.now(clock)) == 0) {
                if (jobs.existsById(id)) {
                    throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.INVALID_JOB_STATE,
                            "Only failed or dead jobs can be retried");
                }
                return Optional.<ScriptJob>empty();
            }
            return jobs.findById(id);
        });
        if (job != null && job.isPresent()) {
            wakeUp();
        }
        return job == null ? Optional.empty() : job;
    }

    void poll() {
        Instant now = Instant.now(clock);
        // A job left RUNNING by a crashed instance is retried once its run must have ended.
        Duration stale = settings.limits().timeout().multipliedBy(2).plusMinutes(1);
        transaction.executeWithoutResult(status -> jobs.releaseStale(now.minus(stale), now));
        dispatchDue(now);
        if (Duration.between(lastPurge, now).compareTo(PURGE_EVERY) >= 0) {
            lastPurge = now;
            history.purge();
        }
    }

    // Fills the free workers with due jobs, oldest first, skipping the projects at their quota.
    private void dispatchDue(Instant now) {
        while (freeWorkers.availablePermits() > 0) {
            Map<Long, Long> running = new HashMap<>();
            transaction.execute(status -> jobs.countRunningPerProject()).forEach(load ->
                    running.put(load.getProjectId(), load.getRunning()));
            List<Long> full = running.entrySet().stream()
                    .filter(entry -> entry.getValue() >= settings.jobsPerProject()).map(Map.Entry::getKey).toList();
            List<DueJob> due = transaction.execute(status -> jobs.findDue(DUE, now, full.isEmpty() ? NO_PROJECT : full,
                    Limit.of(settings.batchSize())));
            boolean started = false;
            for (DueJob job : due == null ? List.<DueJob>of() : due) {
                Long project = job.getProjectId();
                if (project != null && running.getOrDefault(project, 0L) >= settings.jobsPerProject()) {
                    continue;
                }
                if (!freeWorkers.tryAcquire()) {
                    return;
                }
                Integer claimed = transaction.execute(status -> jobs.claim(job.getId(), DUE, Instant.now(clock)));
                if (claimed == null || claimed != 1) {
                    freeWorkers.release();
                    continue;
                }
                if (project != null) {
                    running.merge(project, 1L, Long::sum);
                }
                started = true;
                workers.execute(() -> runClaimed(job.getId()));
            }
            if (!started) {
                return;
            }
        }
    }

    private void runClaimed(Long id) {
        try {
            process(id);
        } catch (RuntimeException exception) {
            log.error("Hook job {} failed with {}", id, exception.getClass().getName());
            finish(id, ScriptJobStatus.DEAD, "INTERNAL_ERROR: " + exception.getClass().getSimpleName(), null);
        } finally {
            freeWorkers.release();
            wakeUp();
        }
    }

    private void process(Long id) {
        ScriptJob job = transaction.execute(status -> jobs.findById(id).orElse(null));
        if (job == null) {
            return;
        }
        RegistrySnapshot snapshot = registry.snapshot();
        Optional<HookDefinition> found = snapshot.hook(job.getHookName());
        if (found.isEmpty()) {
            finish(id, ScriptJobStatus.DEAD, "Hook removed or invalid", null);
            return;
        }
        HookDefinition hook = found.get();
        JsonNode payload = jsonMapper.readTree(job.getPayload());
        // Checked again at run time: the runAs user may have lost the project since the event.
        if (payload.path(HookPayloads.SKIPPED).asBoolean(false)
                || scope.decide(hook, job.getProjectId()) != HookScope.Decision.RUN) {
            finish(id, ScriptJobStatus.DEAD, Reason.PROJECT_NOT_VISIBLE + ": "
                    + HookScope.notVisible(hook, payload.path("projectKey").asString(null)), null);
            return;
        }
        ScriptResult result = runner.run(new ScriptInvocation(hook.name(), hook.script(), snapshot.sandbox(),
                snapshot.settings(), hook.limits(), hook.runAs(), payload, false, job.getDepth() + 1));
        if (result.succeeded()) {
            history.record(ScriptKind.HOOK, hook.name(), ScriptRunStatus.SUCCESS, result, job.getEvent(),
                    hook.runAs(), id);
            finish(id, ScriptJobStatus.DONE, null, null);
            return;
        }
        if (result.failure().reason() == Reason.BUSY) {
            postpone(id);
            return;
        }
        history.record(ScriptKind.HOOK, hook.name(), ScriptRunStatus.FAILED, result, job.getEvent(), hook.runAs(), id);
        String error = ScriptHistory.truncate(result.failure().reason() + ": " + result.failure().getMessage());
        if (job.getAttempts() > hook.retryMax()) {
            log.warn("Hook job {} ({}) dead after {} attempt(s): {}", id, hook.name(), job.getAttempts(), error);
            finish(id, ScriptJobStatus.DEAD, error, null);
        } else {
            finish(id, ScriptJobStatus.FAILED, error, Instant.now(clock).plus(backoff(hook, job.getAttempts())));
        }
    }

    // backoffSeconds, doubled after each failed attempt, at most one hour.
    static Duration backoff(HookDefinition hook, int attempts) {
        Duration delay = Duration.ofSeconds(hook.backoffSeconds()).multipliedBy(1L << Math.min(attempts - 1, 20));
        return delay.compareTo(MAX_BACKOFF) > 0 ? MAX_BACKOFF : delay;
    }

    // Every run slot of the node was taken: the job did not run, so the attempt is given back.
    private void postpone(Long id) {
        transaction.executeWithoutResult(tx -> jobs.findById(id).ifPresent(job -> {
            job.setAttempts(job.getAttempts() - 1);
            job.setStatus(job.getAttempts() == 0 ? ScriptJobStatus.PENDING : ScriptJobStatus.FAILED);
            job.setLockedAt(null);
            job.setNextAttemptAt(Instant.now(clock).plus(BUSY_DELAY));
        }));
    }

    private void finish(Long id, ScriptJobStatus status, String error, Instant nextAttemptAt) {
        transaction.executeWithoutResult(tx -> jobs.findById(id).ifPresent(job -> {
            job.setStatus(status);
            job.setLastError(error);
            job.setLockedAt(null);
            if (nextAttemptAt != null) {
                job.setNextAttemptAt(nextAttemptAt);
            }
        }));
    }

    @Override
    public void destroy() throws InterruptedException {
        poller.stop();
        workers.shutdownNow();
        workers.awaitTermination(5, TimeUnit.SECONDS);
    }
}
