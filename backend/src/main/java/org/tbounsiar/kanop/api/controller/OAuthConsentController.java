// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.OAuthConsentDto;
import org.tbounsiar.kanop.api.service.OAuthConsentService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/oauth/consent")
@RequiredArgsConstructor
public class OAuthConsentController {

    private final OAuthConsentService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public OAuthConsentDto get(@RequestParam(name = "client_id", required = false) String clientId,
                               @RequestParam(required = false) String scope) {
        return service.details(clientId, scope);
    }
}
