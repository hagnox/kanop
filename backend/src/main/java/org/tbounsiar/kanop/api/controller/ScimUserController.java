// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ScimListResponse;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.dto.ScimUser;
import org.tbounsiar.kanop.api.service.ScimUserService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping(path = ScimSchemas.PATH + "/Users",
        produces = {ScimSchemas.MEDIA_TYPE, MediaType.APPLICATION_JSON_VALUE})
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN') and hasAuthority('SCOPE_kanop.scim')")
public class ScimUserController {

    private final ScimUserService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public ScimListResponse<ScimUser> list(@RequestParam(required = false) String filter,
                                           @RequestParam(required = false) Integer startIndex,
                                           @RequestParam(required = false) Integer count) {
        return service.list(filter, startIndex, count);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{id}")
    public ScimUser get(@PathVariable String id) {
        return service.get(id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping
    public ResponseEntity<ScimUser> create(@RequestBody JsonNode body) {
        ScimUser created = service.create(body);
        return ResponseEntity.created(URI.create(created.meta().location())).body(created);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{id}")
    public ScimUser replace(@PathVariable String id, @RequestBody JsonNode body) {
        return service.replace(id, body);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PatchMapping("/{id}")
    public ScimUser patch(@PathVariable String id, @RequestBody JsonNode body) {
        return service.patch(id, body);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id) {
        service.delete(id);
    }
}
