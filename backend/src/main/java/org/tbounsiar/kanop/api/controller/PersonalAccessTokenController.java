// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.CreatePersonalAccessTokenRequest;
import org.tbounsiar.kanop.api.dto.CurrentTokenDto;
import org.tbounsiar.kanop.api.dto.CreatedPersonalAccessTokenDto;
import org.tbounsiar.kanop.api.dto.PersonalAccessTokenDto;
import org.tbounsiar.kanop.api.dto.ProgrammaticAccessStateDto;
import org.tbounsiar.kanop.api.service.CurrentTokenService;
import org.tbounsiar.kanop.api.service.PersonalAccessTokenService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/me/tokens")
@RequiredArgsConstructor
public class PersonalAccessTokenController {

    private final PersonalAccessTokenService service;
    private final CurrentTokenService currentToken;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<PersonalAccessTokenDto> list() {
        return service.list();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/current")
    public CurrentTokenDto current() {
        return currentToken.current();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/access")
    public ProgrammaticAccessStateDto access() {
        return service.access();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedPersonalAccessTokenDto create(@Valid @RequestBody CreatePersonalAccessTokenRequest request) {
        return service.create(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable Long id) {
        service.revoke(id);
    }
}
