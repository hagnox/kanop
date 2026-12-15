// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto;
import org.tbounsiar.kanop.api.dto.AssistantSettingsDto;
import org.tbounsiar.kanop.api.dto.AssistantSettingsRequest;
import org.tbounsiar.kanop.api.service.AssistantSettingsService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/admin/assistant-settings")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminAssistantSettingsController {

    private final AssistantSettingsService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public AssistantSettingsDto get() {
        return service.get();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping
    public AssistantSettingsDto update(@Valid @RequestBody AssistantSettingsRequest request) {
        return service.update(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/api-key")
    public AssistantSettingsDto deleteApiKey() {
        return service.deleteApiKey();
    }

    @AccessLevel(TokenLevel.READ)
    @PostMapping("/test")
    public AssistantConnectionResultDto test() {
        return service.testConnection();
    }
}
