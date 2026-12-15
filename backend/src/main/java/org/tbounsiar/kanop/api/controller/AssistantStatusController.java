// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AssistantStatusDto;
import org.tbounsiar.kanop.api.service.AssistantConversationService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/** Whether the signed-in user can use the assistant panel, on the page's project when there is one. */
@RestController
@RequestMapping("/api/v1/assistant/status")
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
public class AssistantStatusController {

    private final AssistantConversationService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public AssistantStatusDto status(@RequestParam(required = false) Long projectId) {
        return service.status(projectId);
    }
}
