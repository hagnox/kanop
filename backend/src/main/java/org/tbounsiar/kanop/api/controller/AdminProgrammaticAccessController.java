// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ProgrammaticAccessDto;
import org.tbounsiar.kanop.api.dto.ProgrammaticAccessUpdateRequest;
import org.tbounsiar.kanop.api.service.AdminProgrammaticAccessService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/admin/programmatic-access")
@RequiredArgsConstructor
public class AdminProgrammaticAccessController {

    private final AdminProgrammaticAccessService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public ProgrammaticAccessDto get() {
        return service.get();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping
    public ProgrammaticAccessDto update(@Valid @RequestBody ProgrammaticAccessUpdateRequest request) {
        return service.update(request);
    }
}
