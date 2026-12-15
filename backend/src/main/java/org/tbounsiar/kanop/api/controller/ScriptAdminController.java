// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.MappingReportDto;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.dto.ScriptJobDto;
import org.tbounsiar.kanop.api.dto.ScriptRunDto;
import org.tbounsiar.kanop.api.dto.ScriptingStatusDto;
import org.tbounsiar.kanop.api.model.ScriptJobStatus;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.scripting.admin.ScriptAdminAccess;

// The class-level rule also covers the disabled mode, so a non-administrator never learns whether
// scripting is on.
@RestController
@RequestMapping("/api/v1/admin/scripting")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ScriptAdminController {

    private final ScriptAdminAccess access;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/status")
    public ScriptingStatusDto status() {
        return access.status();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/reload")
    public ScriptingStatusDto reload() {
        return access.require().reload();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/runs")
    public PageDto<ScriptRunDto> runs(@RequestParam(required = false) ScriptKind kind,
                                      @RequestParam(required = false) String name,
                                      @RequestParam(required = false) ScriptRunStatus status,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return access.require().runs(kind, name, status, page, size);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/jobs")
    public PageDto<ScriptJobDto> jobs(@RequestParam(required = false) ScriptJobStatus status,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return access.require().jobs(status, page, size);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/jobs/{id}/retry")
    public ScriptJobDto retryJob(@PathVariable Long id) {
        return access.require().retryJob(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/schedules/{name}/run")
    public ScriptRunDto runSchedule(@PathVariable String name) {
        return access.require().runSchedule(name);
    }

    @AccessLevel(TokenLevel.READ)
    @PostMapping("/mappings/{name}/dry-run")
    public MappingReportDto dryRunMapping(@PathVariable String name) {
        return access.require().dryRunMapping(name);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/mappings/{name}/run")
    public MappingReportDto runMapping(@PathVariable String name) {
        return access.require().runMapping(name);
    }
}
