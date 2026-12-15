// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.schedule;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;
import java.util.function.Consumer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.support.CronTrigger;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.config.MappingDefinition;
import org.tbounsiar.kanop.scripting.config.RegistryReloadedEvent;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot;
import org.tbounsiar.kanop.scripting.config.ScheduleDefinition;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptInvocation;
import org.tbounsiar.kanop.scripting.engine.ScriptResult;
import org.tbounsiar.kanop.scripting.engine.ScriptRunner;
import org.tbounsiar.kanop.scripting.mapping.MappingRunner;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

// Fires schedules and scheduled mappings on a private scheduler (no @EnableScheduling), rebuilt on
// each reload of the config folder. A schedule never runs twice at the same time: a firing (or a
// manual run) that finds the previous one still running is skipped. In-memory only, per instance.
@Slf4j
@Component
@ConditionalOnScripting
public class ScriptScheduler implements DisposableBean {

    public enum Outcome {
        RAN, ALREADY_RUNNING, UNKNOWN
    }

    static final String MANUAL = "manual";
    private static final String SCHEDULE_PREFIX = "schedule:";
    private static final String MAPPING_PREFIX = "mapping:";

    private final ScriptRegistry registry;
    private final ScriptRunner runner;
    private final ScriptHistory history;
    private final MappingRunner mappings;
    private final JsonMapper jsonMapper;
    private final Clock clock;
    private final ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
    private final Set<String> running = ConcurrentHashMap.newKeySet();
    private final List<ScheduledFuture<?>> futures = new ArrayList<>();

    public ScriptScheduler(ScriptRegistry registry, ScriptRunner runner, ScriptHistory history, MappingRunner mappings,
                           JsonMapper jsonMapper, Clock clock) {
        this.registry = registry;
        this.runner = runner;
        this.history = history;
        this.mappings = mappings;
        this.jsonMapper = jsonMapper;
        this.clock = clock;
        scheduler.setPoolSize(2);
        scheduler.setThreadNamePrefix("kanop-script-schedule-");
        scheduler.setDaemon(true);
        scheduler.setClock(clock);
        scheduler.setRemoveOnCancelPolicy(true);
        scheduler.initialize();
    }

    @EventListener
    public synchronized void onReload(RegistryReloadedEvent event) {
        futures.forEach(future -> future.cancel(false));
        futures.clear();
        RegistrySnapshot snapshot = event.snapshot();
        for (ScheduleDefinition schedule : snapshot.schedules().values()) {
            futures.add(schedule(schedule.cron(), schedule.zone(),
                    () -> runSchedule(schedule.name(), "cron", run -> { })));
        }
        for (MappingDefinition mapping : snapshot.mappings().values()) {
            for (String cron : mapping.crons()) {
                futures.add(schedule(cron, mapping.zone(), () -> runMapping(mapping.name())));
            }
        }
    }

    private ScheduledFuture<?> schedule(String cron, ZoneId zone, Runnable task) {
        return scheduler.schedule(() -> {
            try {
                task.run();
            } catch (RuntimeException exception) {
                log.error("Scheduled script failed with {}", exception.getClass().getName());
            }
        }, new CronTrigger(cron, zone));
    }

    // Runs a schedule now on the calling thread (cron firing, admin or test).
    public Outcome runSchedule(String name) {
        return runSchedule(name, MANUAL, run -> { });
    }

    // Same, handing the recorded run (null when it could not be saved) to recorded.
    public Outcome runSchedule(String name, Consumer<ScriptRun> recorded) {
        return runSchedule(name, MANUAL, recorded);
    }

    private Outcome runSchedule(String name, String trigger, Consumer<ScriptRun> recorded) {
        RegistrySnapshot snapshot = registry.snapshot();
        ScheduleDefinition schedule = snapshot.schedule(name).orElse(null);
        if (schedule == null) {
            return Outcome.UNKNOWN;
        }
        return guarded(SCHEDULE_PREFIX + name, () -> {
            ObjectNode input = jsonMapper.createObjectNode();
            input.put("trigger", trigger);
            input.put("schedule", name);
            input.put("firedAt", Instant.now(clock).toString());
            ScriptResult result = runner.run(new ScriptInvocation(name, schedule.script(), snapshot.sandbox(),
                    snapshot.settings(), schedule.limits(), schedule.runAs(), input, false, 1));
            recorded.accept(history.record(ScriptKind.SCHEDULE, name, result.succeeded() ? ScriptRunStatus.SUCCESS
                    : ScriptRunStatus.FAILED, result, trigger, schedule.runAs(), null));
            if (!result.succeeded()) {
                log.warn("Schedule {} failed: {}", name, result.failure().reason());
            }
        });
    }

    // Runs the schedule trigger of a mapping now on the calling thread.
    public Outcome runMapping(String name) {
        if (registry.snapshot().mapping(name).filter(MappingDefinition::scheduled).isEmpty()) {
            return Outcome.UNKNOWN;
        }
        return guarded(MAPPING_PREFIX + name, () -> mappings.runScheduled(name));
    }

    public boolean isRunning(String scheduleName) {
        return running.contains(SCHEDULE_PREFIX + scheduleName);
    }

    private Outcome guarded(String key, Runnable task) {
        if (!running.add(key)) {
            log.warn("{} is still running, this run is skipped", key);
            return Outcome.ALREADY_RUNNING;
        }
        try {
            task.run();
            return Outcome.RAN;
        } finally {
            running.remove(key);
        }
    }

    @Override
    public void destroy() {
        scheduler.shutdown();
    }
}
