// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AuditSettingsDto;
import org.tbounsiar.kanop.api.service.AdminAuditService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/admin/audit-settings")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminAuditSettingsController {

    private final AdminAuditService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public AuditSettingsDto get() {
        return service.settings();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping
    public AuditSettingsDto update(@Valid @RequestBody AuditSettingsDto request) {
        return service.updateSettings(request);
    }
}
