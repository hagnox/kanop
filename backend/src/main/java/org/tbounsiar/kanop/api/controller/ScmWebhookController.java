// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.WebhookReceipt;
import org.tbounsiar.kanop.api.service.ScmConnectionService;
import org.tbounsiar.kanop.api.service.ScmWebhookService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.common.RequestBodies;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scm.WebhookRequest;

// Reached through ScmWebhookSecurityConfig (no session, no CSRF): the service authenticates the
// forge by the signature of the raw body, which is why the body is read here and not bound.
@RestController
@RequiredArgsConstructor
public class ScmWebhookController {

    private final ScmWebhookService webhookService;
    private final KanopProperties properties;

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping(ScmConnectionService.WEBHOOK_PATH + "{connectionId}")
    public ResponseEntity<WebhookReceipt> receive(@PathVariable Long connectionId, HttpServletRequest request) {
        byte[] body = RequestBodies.read(request, properties.scm().maxWebhookBytes());
        Map<String, String> headers = new HashMap<>();
        for (String name : Collections.list(request.getHeaderNames())) {
            headers.putIfAbsent(name.toLowerCase(Locale.ROOT), request.getHeader(name));
        }
        return ResponseEntity.accepted().body(webhookService.receive(connectionId, new WebhookRequest(headers, body)));
    }
}
