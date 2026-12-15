// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.ScimListResponse;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.service.ScimDiscoveryService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping(path = ScimSchemas.PATH, produces = {ScimSchemas.MEDIA_TYPE, MediaType.APPLICATION_JSON_VALUE})
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN') and hasAuthority('SCOPE_kanop.scim')")
public class ScimDiscoveryController {

    private final ScimDiscoveryService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/ServiceProviderConfig")
    public JsonNode serviceProviderConfig() {
        return service.serviceProviderConfig();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/ResourceTypes")
    public ScimListResponse<JsonNode> resourceTypes() {
        return service.resourceTypes();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/ResourceTypes/{id}")
    public JsonNode resourceType(@PathVariable String id) {
        return service.resourceType(id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/Schemas")
    public ScimListResponse<JsonNode> schemas() {
        return service.schemas();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/Schemas/{id}")
    public JsonNode schema(@PathVariable String id) {
        return service.schema(id);
    }
}
