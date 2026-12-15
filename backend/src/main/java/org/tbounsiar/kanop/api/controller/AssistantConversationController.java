// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AssistantConversationDto;
import org.tbounsiar.kanop.api.dto.AssistantConversationSummaryDto;
import org.tbounsiar.kanop.api.dto.AssistantMessageRequest;
import org.tbounsiar.kanop.api.service.AssistantConversationService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import tools.jackson.databind.json.JsonMapper;

/**
 * The signed-in user's assistant conversations. A message, a confirmation and a cancellation answer with
 * server-sent events written while the turn runs, in the request's own thread: the tools run in the user's security
 * context, and a refusal found before the first event is an ordinary error answer.
 */
@RestController
@RequestMapping("/api/v1/assistant/conversations")
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
public class AssistantConversationController {

    private final AssistantConversationService service;
    private final JsonMapper jsonMapper;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<AssistantConversationSummaryDto> list() {
        return service.list();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{conversationId}")
    public AssistantConversationDto get(@PathVariable Long conversationId) {
        return service.get(conversationId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{conversationId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long conversationId) {
        service.delete(conversationId);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    public void start(@Valid @RequestBody AssistantMessageRequest request, HttpServletResponse response) {
        service.start(request, new SseAssistantStream(response, jsonMapper));
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{conversationId}/messages")
    public void send(@PathVariable Long conversationId, @Valid @RequestBody AssistantMessageRequest request,
                     HttpServletResponse response) {
        service.send(conversationId, request, new SseAssistantStream(response, jsonMapper));
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{conversationId}/confirmations/{messageId}/confirm")
    public void confirm(@PathVariable Long conversationId, @PathVariable Long messageId,
                        HttpServletResponse response) {
        service.confirm(conversationId, messageId, new SseAssistantStream(response, jsonMapper));
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{conversationId}/confirmations/{messageId}/cancel")
    public void cancel(@PathVariable Long conversationId, @PathVariable Long messageId,
                       HttpServletResponse response) {
        service.cancel(conversationId, messageId, new SseAssistantStream(response, jsonMapper));
    }
}
