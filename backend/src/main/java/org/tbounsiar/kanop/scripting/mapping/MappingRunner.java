// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.mapping;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.tbounsiar.kanop.api.dto.DesiredMembership;
import org.tbounsiar.kanop.api.dto.ReconciliationReport;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.MembershipReconciliationService;
import org.tbounsiar.kanop.auth.external.SsoLoginEvent;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.config.MappingDefinition;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptInvocation;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;
import org.tbounsiar.kanop.scripting.engine.ScriptResult;
import org.tbounsiar.kanop.scripting.engine.ScriptRunner;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

// Runs entitlement mappings. The script gets no Kanop identity and cannot write (it only computes a
// desired state, usually from kanop.http); the diff is applied by MembershipReconciliationService as
// the system (scripting decision S2), allowed because mapping files come from the deployment config.
@Slf4j
@Component
@ConditionalOnScripting
public class MappingRunner {

    static final String LOGIN = "login";
    static final String SCHEDULE = "schedule";
    static final String DRY_RUN = "dry-run";
    static final String MANUAL = "manual";
    private static final Duration LOGIN_TIMEOUT = Duration.ofSeconds(5);

    private final ScriptRegistry registry;
    private final ScriptRunner runner;
    private final ScriptHistory history;
    private final MembershipReconciliationService reconciliation;
    private final UserRepository userRepository;
    private final JsonMapper jsonMapper;
    // Two runs of one mapping (a login during a scheduled run) apply their diffs one after the other.
    private final Map<String, ReentrantLock> locks = new ConcurrentHashMap<>();

    public MappingRunner(ScriptRegistry registry, ScriptRunner runner, ScriptHistory history,
                         MembershipReconciliationService reconciliation, UserRepository userRepository,
                         JsonMapper jsonMapper) {
        this.registry = registry;
        this.runner = runner;
        this.history = history;
        this.reconciliation = reconciliation;
        this.userRepository = userRepository;
        this.jsonMapper = jsonMapper;
    }

    // Scheduled trigger: the script returns the desired state of every user.
    public ReconciliationReport runScheduled(String name) {
        RegistrySnapshot snapshot = registry.snapshot();
        MappingDefinition mapping = snapshot.mapping(name).orElse(null);
        if (mapping == null) {
            return null;
        }
        return run(snapshot, mapping, mapping.limits(), SCHEDULE, input(SCHEDULE), null, !mapping.dryRun());
    }

    // Admin preview of a scheduled run: the script runs, the diff is computed, nothing is written.
    @PreAuthorize("hasRole('ADMIN')")
    public ReconciliationReport dryRun(String name) {
        return runForAdmin(name, DRY_RUN, false);
    }

    // Admin run of the schedule trigger now; applies the diff unless the mapping is report-only or the
    // removal guard blocks it.
    @PreAuthorize("hasRole('ADMIN')")
    public ReconciliationReport runNow(String name) {
        return runForAdmin(name, MANUAL, true);
    }

    private ReconciliationReport runForAdmin(String name, String trigger, boolean apply) {
        RegistrySnapshot snapshot = registry.snapshot();
        MappingDefinition mapping = snapshot.mapping(name)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCRIPT_NOT_FOUND));
        if (!mapping.scheduled()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "Only mappings with a schedule trigger can be run on demand");
        }
        ReconciliationReport report = run(snapshot, mapping, mapping.limits(), trigger, input(SCHEDULE), null,
                apply && !mapping.dryRun());
        if (report == null) {
            throw new ApiRuntimeException(HttpStatus.INTERNAL_SERVER_ERROR, Code.SCRIPT_ERROR, "The script failed");
        }
        return report;
    }

    // After the login transaction commits (immediately when there is none). Never throws: a mapping
    // failure must not block the login.
    @TransactionalEventListener(fallbackExecution = true)
    public void onLogin(SsoLoginEvent event) {
        try {
            RegistrySnapshot snapshot = registry.snapshot();
            List<MappingDefinition> mappings = snapshot.loginMappings();
            User user = mappings.isEmpty() ? null : userRepository.findById(event.userId()).orElse(null);
            if (user == null) {
                return;
            }
            for (MappingDefinition mapping : mappings) {
                ObjectNode input = input(LOGIN);
                input.put("provider", event.registrationId());
                ObjectNode account = input.putObject("user");
                account.put("username", user.getUsername());
                account.put("email", user.getEmail());
                input.set("claims", LoginClaims.of(event.attributes(), jsonMapper));
                run(snapshot, mapping, loginLimits(mapping.limits()), LOGIN, input, user.getId(), !mapping.dryRun());
            }
        } catch (RuntimeException exception) {
            log.error("Login mappings failed with {}", exception.getClass().getName());
        }
    }

    // The login waits for its mappings (the roles must exist on the first page), so they get a short timeout.
    private static ScriptLimits loginLimits(ScriptLimits limits) {
        return limits.timeout().compareTo(LOGIN_TIMEOUT) <= 0 ? limits
                : new ScriptLimits(limits.statements(), LOGIN_TIMEOUT);
    }

    // null when the script failed (recorded in the history, nothing applied).
    private ReconciliationReport run(RegistrySnapshot snapshot, MappingDefinition mapping, ScriptLimits limits,
                                     String trigger, ObjectNode input, Long onlyUserId, boolean apply) {
        ScriptResult result = runner.run(new ScriptInvocation(mapping.name(), mapping.script(), snapshot.sandbox(),
                snapshot.settings(), limits, ScriptInvocation.NO_IDENTITY, input, true, 1));
        if (!result.succeeded()) {
            history.record(ScriptKind.MAPPING, mapping.name(), ScriptRunStatus.FAILED, result, trigger, null, null);
            log.warn("Mapping {} ({}) failed: {}", mapping.name(), trigger, result.failure().reason());
            return null;
        }
        List<DesiredMembership> desired;
        try {
            desired = MappingOutput.parse(result.output());
        } catch (ScriptFailure failure) {
            history.record(ScriptKind.MAPPING, mapping.name(), ScriptRunStatus.FAILED,
                    new ScriptResult(null, failure, result.startedAt(), result.durationMs()), trigger, null, null);
            log.warn("Mapping {} ({}) returned an invalid output: {}", mapping.name(), trigger, failure.getMessage());
            return null;
        }
        ReentrantLock lock = locks.computeIfAbsent(mapping.name(), name -> new ReentrantLock());
        lock.lock();
        ReconciliationReport report;
        try {
            report = reconciliation.reconcile(mapping.name(), onlyUserId, desired, mapping.maxRemovals(), apply);
        } catch (RuntimeException exception) {
            history.record(ScriptKind.MAPPING, mapping.name(), ScriptRunStatus.FAILED,
                    new ScriptResult(null, new ScriptFailure(ScriptFailure.Reason.HOST_ERROR,
                            "INTERNAL_ERROR: " + exception.getClass().getSimpleName()), result.startedAt(),
                            result.durationMs()), trigger, null, null);
            log.error("Mapping {} ({}) could not be applied: {}", mapping.name(), trigger,
                    exception.getClass().getName());
            return null;
        } finally {
            lock.unlock();
        }
        if (onlyUserId != null && report.counts().ignored() > 0) {
            log.warn("Login mapping {} returned {} entr(ies) for other users or unknown projects, ignored",
                    mapping.name(), report.counts().ignored());
        }
        String caller = onlyUserId == null ? null : String.valueOf(onlyUserId);
        if (apply && report.guard().blocked()) {
            ScriptFailure guard = new ScriptFailure(ScriptFailure.Reason.HOST_ERROR, "REMOVAL_GUARD: the run would "
                    + "remove " + report.guard().removedRows() + " of " + report.guard().managedRows()
                    + " managed rows, nothing applied");
            history.record(ScriptKind.MAPPING, mapping.name(), ScriptRunStatus.FAILED,
                    new ScriptResult(null, guard, result.startedAt(), result.durationMs()), trigger, null, null, caller,
                    summary(report));
            log.warn("Mapping {} ({}) refused by the removal guard: {} of {} rows", mapping.name(), trigger,
                    report.guard().removedRows(), report.guard().managedRows());
            return report;
        }
        history.record(ScriptKind.MAPPING, mapping.name(), ScriptRunStatus.SUCCESS, result, trigger, null, null, caller,
                summary(report));
        return report;
    }

    private ObjectNode input(String trigger) {
        ObjectNode input = jsonMapper.createObjectNode();
        input.put("trigger", trigger);
        return input;
    }

    private String summary(ReconciliationReport report) {
        ObjectNode summary = jsonMapper.valueToTree(report.counts());
        summary.put("applied", report.applied());
        summary.put("blocked", report.guard().blocked());
        return jsonMapper.writeValueAsString(summary);
    }
}
