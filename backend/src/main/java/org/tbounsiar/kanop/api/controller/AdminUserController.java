// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AdminUserDto;
import org.tbounsiar.kanop.api.dto.CreateUserRequest;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.dto.SetPasswordRequest;
import org.tbounsiar.kanop.api.dto.UpdateUserRequest;
import org.tbounsiar.kanop.api.dto.UserAdminRequest;
import org.tbounsiar.kanop.api.dto.UserEnabledRequest;
import org.tbounsiar.kanop.api.service.AdminUserService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserController {

    private final AdminUserService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public PageDto<AdminUserDto> list(@RequestParam(required = false) String query,
                                      @RequestParam(defaultValue = "ALL") AdminUserService.State state,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size) {
        return service.list(query, state, page, size);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public AdminUserDto get(@PathVariable Long id) {
        return service.get(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AdminUserDto create(@Valid @RequestBody CreateUserRequest request) {
        return service.create(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public AdminUserDto update(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest request) {
        return service.update(id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/enabled")
    public AdminUserDto setEnabled(@PathVariable Long id, @Valid @RequestBody UserEnabledRequest request) {
        return service.setEnabled(id, request.enabled());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/admin")
    public AdminUserDto setAdmin(@PathVariable Long id, @Valid @RequestBody UserAdminRequest request) {
        return service.setAdmin(id, request.admin());
    }

    // Idempotent: an account that is not pending is answered as it is.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/{id}/activation")
    public AdminUserDto activate(@PathVariable Long id) {
        return service.activate(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setPassword(@PathVariable Long id, @Valid @RequestBody SetPasswordRequest request) {
        service.setPassword(id, request);
    }
}
