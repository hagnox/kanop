// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.hook;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.event.CommentAddedEvent;
import org.tbounsiar.kanop.api.event.ItemChangedEvent;
import org.tbounsiar.kanop.api.event.StoryStateChangedEvent;
import org.tbounsiar.kanop.api.event.TaskStateChangedEvent;
import org.tbounsiar.kanop.api.event.TimeboxChangedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScriptJob;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.ScriptText;
import org.tbounsiar.kanop.scripting.config.BlockedHook;
import org.tbounsiar.kanop.scripting.config.HookDefinition;
import org.tbounsiar.kanop.scripting.config.HookMode;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import org.tbounsiar.kanop.scripting.engine.ScriptInvocation;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;
import org.tbounsiar.kanop.scripting.engine.ScriptResult;
import org.tbounsiar.kanop.scripting.engine.ScriptRunner;
import org.tbounsiar.kanop.scripting.engine.ScriptScope;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

// Matches domain events against the hooks of the current snapshot. Sync hooks run at once, inside
// the caller's transaction, and refuse the change by throwing; so does a sync hook whose file did not
// load (BlockedHook). Async hooks become script_job rows written just before the caller's commit: a
// rollback leaves no job behind. HookScope decides first whether the runAs user may see the project.
@Slf4j
@Component
@ConditionalOnScripting
public class HookDispatcher {

    private static final int MAX_REJECT_MESSAGE = 300;

    private final ScriptRegistry registry;
    private final HookPayloads payloads;
    private final HookScope scope;
    private final ScriptRunner runner;
    private final ScriptHistory history;
    private final ScriptJobRepository jobs;
    private final HookJobWorker worker;
    private final TransactionTemplate transaction;
    private final Clock clock;
    private final Duration syncTimeout;

    public HookDispatcher(ScriptRegistry registry, HookPayloads payloads, HookScope scope, ScriptRunner runner,
                          ScriptHistory history, ScriptJobRepository jobs, HookJobWorker worker,
                          PlatformTransactionManager transactions, Clock clock, KanopProperties properties) {
        this.registry = registry;
        this.payloads = payloads;
        this.scope = scope;
        this.runner = runner;
        this.history = history;
        this.jobs = jobs;
        this.worker = worker;
        this.transaction = new TransactionTemplate(transactions);
        this.clock = clock;
        this.syncTimeout = properties.scripting().limits().syncTimeout();
    }

    @EventListener
    public void onItemChanged(ItemChangedEvent event) {
        String entity = event.type().name().toLowerCase(Locale.ROOT);
        dispatch(new HookEvent(entity + "." + event.change().name().toLowerCase(Locale.ROOT), entity,
                event.projectId(), event.itemId(), event.item(), event.actorId(), null, null));
    }

    @EventListener
    public void onStoryStateChanged(StoryStateChangedEvent event) {
        dispatch(new HookEvent("story.stateChanged", "story", event.projectId(), event.storyId(), null,
                event.actorId(), event.from().name(), event.to().name()));
    }

    @EventListener
    public void onTaskStateChanged(TaskStateChangedEvent event) {
        dispatch(new HookEvent("task.stateChanged", "task", event.projectId(), event.taskId(), null,
                event.actorId(), event.from().name(), event.to().name()));
    }

    @EventListener
    public void onTimeboxChanged(TimeboxChangedEvent event) {
        String entity = event.kind().name().toLowerCase(Locale.ROOT);
        dispatch(new HookEvent(entity + "." + event.change().name().toLowerCase(Locale.ROOT), entity,
                event.projectId(), event.timeboxId(), event.timebox(), event.actorId(), null, null));
    }

    @EventListener
    public void onCommentAdded(CommentAddedEvent event) {
        dispatch(new HookEvent("comment.added", "comment", event.projectId(), event.commentId(), null,
                event.actorId(), null, null));
    }

    private void dispatch(HookEvent event) {
        RegistrySnapshot snapshot = registry.snapshot();
        List<HookDefinition> hooks = snapshot.hooksOn(event.name());
        List<BlockedHook> blocked = snapshot.blockedOn(event.name());
        if (hooks.isEmpty() && blocked.isEmpty()) {
            return;
        }
        int depth = ScriptScope.depth();
        if (depth >= ScriptScope.MAX_DEPTH) {
            log.warn("Hooks on {} skipped: scripts nested {} levels deep", event.name(), depth);
            return;
        }
        String projectKey = payloads.projectKey(event.projectId());
        String state = event.to() != null ? event.to() : payloads.stateOf(event.item());
        for (BlockedHook hook : blocked) {
            if (hook.filter().matches(projectKey, state, event.from(), event.to())) {
                refuse(hook.name(), event, Reason.HOOK_INVALID, hook.file() + ": " + hook.reason());
            }
        }
        for (HookDefinition hook : hooks) {
            if (!hook.filter().matches(projectKey, state, event.from(), event.to())) {
                continue;
            }
            if (hook.mode() == HookMode.ASYNC) {
                enqueue(new Pending(hook, event, projectKey, depth));
                continue;
            }
            switch (scope.decide(hook, event.projectId())) {
                case RUN -> runSync(snapshot, hook, payloads.build(event, projectKey), depth);
                case DENY -> refuse(hook.name(), event, Reason.PROJECT_NOT_VISIBLE,
                        HookScope.notVisible(hook, projectKey));
                case IGNORE -> log.debug("Validation hook {} skipped: {}", hook.name(),
                        HookScope.notVisible(hook, projectKey));
            }
        }
    }

    // A validation that cannot run refuses the change (fail closed), recorded as a failed run.
    private void refuse(String hook, HookEvent event, Reason reason, String message) {
        ScriptResult result = new ScriptResult(null, new ScriptFailure(reason, message), Instant.now(clock), 0);
        history.record(ScriptKind.HOOK, hook, ScriptRunStatus.FAILED, result, event.name(), null, null);
        log.warn("Validation hook {} could not run ({}): change refused", hook, reason);
        throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.SCRIPT_REJECTED,
                "Refused by the validation hook " + hook);
    }

    // The writer's transaction stays open for the whole run: at most run-wait for a slot, then
    // sync-timeout (default 3 s), plus the one second grace of a stopped context.
    private void runSync(RegistrySnapshot snapshot, HookDefinition hook, ObjectNode payload, int depth) {
        ScriptLimits limits = hook.limits().cappedBy(new ScriptLimits(hook.limits().statements(), syncTimeout));
        ScriptResult result = runner.run(new ScriptInvocation(hook.name(), hook.script(), snapshot.sandbox(),
                snapshot.settings(), limits, hook.runAs(), payload, true, depth + 1));
        String trigger = payload.get("event").stringValue();
        log.debug("Validation hook {} ran {} ms inside the transaction", hook.name(), result.durationMs());
        if (!result.succeeded() && result.failure().reason() == Reason.BUSY) {
            history.record(ScriptKind.HOOK, hook.name(), ScriptRunStatus.FAILED, result, trigger, hook.runAs(), null);
            log.warn("Validation hook {} found no free script slot: change refused for now", hook.name());
            throw ScriptFailure.busyAnswer();
        }
        if (!result.succeeded()) {
            history.record(ScriptKind.HOOK, hook.name(), ScriptRunStatus.FAILED, result, trigger, hook.runAs(), null);
            log.warn("Validation hook {} failed ({}): change refused", hook.name(), result.failure().reason());
            throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.SCRIPT_REJECTED,
                    "Refused by the validation hook " + hook.name());
        }
        String reason = rejection(result.output());
        if (reason != null) {
            history.record(ScriptKind.HOOK, hook.name(), ScriptRunStatus.REJECTED, result, trigger, hook.runAs(),
                    null);
            throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.SCRIPT_REJECTED, reason);
        }
        history.record(ScriptKind.HOOK, hook.name(), ScriptRunStatus.SUCCESS, result, trigger, hook.runAs(), null);
    }

    // {reject: "message"} refuses the change; the message is reduced to one line of plain text.
    private static String rejection(JsonNode output) {
        JsonNode reject = output == null ? null : output.get("reject");
        if (reject == null || reject.isNull() || (reject.isBoolean() && !reject.asBoolean())) {
            return null;
        }
        String message = reject.isString() ? reject.stringValue() : "Refused by a validation hook";
        message = ScriptText.clean(message.replaceAll("<[^>]*>", ""), MAX_REJECT_MESSAGE);
        return message.isEmpty() ? "Refused by a validation hook" : message;
    }

    private void enqueue(Pending pending) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            transaction.executeWithoutResult(status -> save(pending));
            worker.wakeUp();
            return;
        }
        batch().pending.add(pending);
    }

    // A hook aimed at a project its runAs user cannot read leaves a DEAD job without the project's data,
    // so the administrator sees why it did not run.
    private void save(Pending pending) {
        HookScope.Decision decision = scope.decide(pending.hook(), pending.event().projectId());
        if (decision == HookScope.Decision.IGNORE) {
            return;
        }
        ScriptJob job = new ScriptJob();
        job.setHookName(pending.hook().name());
        job.setEvent(pending.event().name());
        job.setProjectId(pending.event().projectId());
        job.setDepth(pending.depth());
        job.setNextAttemptAt(Instant.now(clock));
        if (decision == HookScope.Decision.DENY) {
            job.setPayload(payloads.skipped(pending.event(), pending.projectKey()).toString());
            job.setStatus(ScriptJobStatus.DEAD);
            job.setLastError(Reason.PROJECT_NOT_VISIBLE + ": "
                    + HookScope.notVisible(pending.hook(), pending.projectKey()) + "; the event was skipped");
        } else {
            job.setPayload(payloads.build(pending.event(), pending.projectKey()).toString());
            job.setStatus(ScriptJobStatus.PENDING);
        }
        jobs.save(job);
    }

    private Batch batch() {
        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) {
            if (synchronization instanceof Batch batch) {
                return batch;
            }
        }
        Batch batch = new Batch();
        TransactionSynchronizationManager.registerSynchronization(batch);
        return batch;
    }

    private record Pending(HookDefinition hook, HookEvent event, String projectKey, int depth) {
    }

    private final class Batch implements TransactionSynchronization {

        private final List<Pending> pending = new ArrayList<>();

        // Payloads are built here so they show the final state of the transaction.
        @Override
        public void beforeCommit(boolean readOnly) {
            pending.forEach(HookDispatcher.this::save);
        }

        @Override
        public void afterCommit() {
            worker.wakeUp();
        }
    }
}
