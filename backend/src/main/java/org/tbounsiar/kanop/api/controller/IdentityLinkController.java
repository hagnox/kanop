// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.LinkStartDto;
import org.tbounsiar.kanop.api.dto.LinkedIdentityDto;
import org.tbounsiar.kanop.api.service.IdentityLinkService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/me/identities")
@RequiredArgsConstructor
public class IdentityLinkController {

    private final IdentityLinkService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<LinkedIdentityDto> list() {
        return service.list();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/link/{registrationId}")
    public LinkStartDto startLink(@PathVariable String registrationId, HttpServletRequest request) {
        return service.startLink(registrationId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unlink(@PathVariable Long id) {
        service.unlink(id);
    }
}
