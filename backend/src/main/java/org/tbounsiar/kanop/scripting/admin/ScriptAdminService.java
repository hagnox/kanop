// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.admin;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.MappingReportDto;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.dto.ReconciliationReport;
import org.tbounsiar.kanop.api.dto.ScriptFileDto;
import org.tbounsiar.kanop.api.dto.ScriptJobDto;
import org.tbounsiar.kanop.api.dto.ScriptRunDto;
import org.tbounsiar.kanop.api.dto.ScriptingStatusDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ScriptJobRepository;
import org.tbounsiar.kanop.api.repository.ScriptRunRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.AuditTarget;
import org.tbounsiar.kanop.api.service.AuditTrail;
import org.tbounsiar.kanop.api.service.PageRequests;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.config.ConfigFileStatus;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptEngine;
import org.tbounsiar.kanop.scripting.hook.HookJobWorker;
import org.tbounsiar.kanop.scripting.mapping.MappingRunner;
import org.tbounsiar.kanop.scripting.schedule.ScriptScheduler;

// Administration of the scripting config folder and its history. Never returns script sources,
// payloads or secrets: the files stay the source of truth.
@Service
@ConditionalOnScripting
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ScriptAdminService {

    private final ScriptRegistry registry;
    private final ScriptEngine engine;
    private final HookJobWorker worker;
    private final ScriptScheduler scheduler;
    private final MappingRunner mappings;
    private final ScriptRunRepository runs;
    private final ScriptJobRepository jobs;
    private final UserRepository users;
    private final KanopProperties properties;
    private final AuditTrail auditTrail;

    public ScriptingStatusDto status() {
        return status(registry.snapshot());
    }

    public ScriptingStatusDto reload() {
        ScriptingStatusDto status = status(registry.reload());
        auditTrail.record(AuditAction.SCRIPTS_RELOADED, AuditTarget.SCRIPTS);
        return status;
    }

    @Transactional(readOnly = true)
    public PageDto<ScriptRunDto> runs(ScriptKind kind, String name, ScriptRunStatus status, int page, int size) {
        return PageDto.of(runs.search(kind, name, status, PageRequests.of(page, size)), ScriptRunDto::of);
    }

    @Transactional(readOnly = true)
    public PageDto<ScriptJobDto> jobs(ScriptJobStatus status, int page, int size) {
        return PageDto.of(jobs.search(status, PageRequests.of(page, size)), ScriptJobDto::of);
    }

    public ScriptJobDto retryJob(Long id) {
        return worker.retry(id).map(ScriptJobDto::of)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.JOB_NOT_FOUND));
    }

    public ScriptRunDto runSchedule(String name) {
        AtomicReference<ScriptRun> recorded = new AtomicReference<>();
        ScriptScheduler.Outcome outcome = scheduler.runSchedule(name, recorded::set);
        if (outcome == ScriptScheduler.Outcome.UNKNOWN) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCRIPT_NOT_FOUND);
        }
        if (outcome == ScriptScheduler.Outcome.ALREADY_RUNNING) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ALREADY_RUNNING, "The schedule is already running");
        }
        if (recorded.get() == null) {
            throw new ApiRuntimeException(HttpStatus.INTERNAL_SERVER_ERROR, Code.SCRIPT_ERROR,
                    "The run could not be recorded");
        }
        return ScriptRunDto.of(recorded.get());
    }

    public MappingReportDto dryRunMapping(String name) {
        return withUsers(mappings.dryRun(name));
    }

    public MappingReportDto runMapping(String name) {
        return withUsers(mappings.runNow(name));
    }

    private MappingReportDto withUsers(ReconciliationReport report) {
        List<Long> ids = report.changes().stream().map(ReconciliationReport.Change::userId)
                .filter(Objects::nonNull).distinct().toList();
        Map<Long, UserSummaryDto> summaries = users.findAllById(ids).stream()
                .collect(Collectors.toMap(User::getId, UserSummaryDto::of));
        return MappingReportDto.of(report, summaries);
    }

    private ScriptingStatusDto status(RegistrySnapshot snapshot) {
        Path dir = Path.of(properties.scripting().dir()).getFileName();
        List<ScriptFileDto> files = snapshot.files().stream().map(file -> {
            ScriptFileDto.Kind kind = kind(file.file());
            String summary = file.status() == ConfigFileStatus.Status.OK ? summary(snapshot, kind, file.name()) : null;
            return new ScriptFileDto(kind, file.name(), file.file(), file.status(), file.message(), summary);
        }).toList();
        return new ScriptingStatusDto(true, dir == null ? null : dir.toString(), properties.scripting().reload(),
                new ScriptingStatusDto.Engine(engine.version(), engine.optimized()), snapshot.loadedAt(), files);
    }

    private static ScriptFileDto.Kind kind(String file) {
        String folder = file.contains("/") ? file.substring(0, file.indexOf('/')) : "";
        return switch (folder) {
            case "hooks" -> ScriptFileDto.Kind.HOOK;
            case "endpoints" -> ScriptFileDto.Kind.ENDPOINT;
            case "schedules" -> ScriptFileDto.Kind.SCHEDULE;
            case "mappings" -> ScriptFileDto.Kind.MAPPING;
            default -> ScriptFileDto.Kind.GLOBAL;
        };
    }

    private static String summary(RegistrySnapshot snapshot, ScriptFileDto.Kind kind, String name) {
        return switch (kind) {
            case HOOK -> snapshot.hook(name)
                    .map(hook -> hook.on() + " " + hook.mode().name().toLowerCase(Locale.ROOT)).orElse(null);
            case ENDPOINT -> snapshot.endpoints().stream().filter(endpoint -> endpoint.name().equals(name))
                    .findFirst().map(ScriptAdminService::endpointSummary).orElse(null);
            case SCHEDULE -> snapshot.schedule(name).map(schedule -> "cron " + schedule.cron()).orElse(null);
            case MAPPING -> snapshot.mapping(name).map(mapping -> "triggers " + String.join(", ",
                    triggers(mapping.onLogin(), mapping.scheduled()))).orElse(null);
            case GLOBAL -> null;
        };
    }

    private static String endpointSummary(EndpointDefinition endpoint) {
        String methods = endpoint.methods().stream().map(Object::toString).sorted().collect(Collectors.joining(","));
        String auth = switch (endpoint.auth()) {
            case EndpointDefinition.KanopAuth ignored -> "kanop";
            case EndpointDefinition.HmacAuth hmac -> hmac.github() ? "hmac github" : "hmac";
            case EndpointDefinition.BearerSecretAuth ignored -> "bearer-secret";
        };
        return methods + " " + EndpointDefinition.PREFIX + endpoint.path() + " " + auth;
    }

    private static List<String> triggers(boolean login, boolean schedule) {
        List<String> triggers = new ArrayList<>();
        if (login) {
            triggers.add("login");
        }
        if (schedule) {
            triggers.add("schedule");
        }
        return triggers;
    }
}
