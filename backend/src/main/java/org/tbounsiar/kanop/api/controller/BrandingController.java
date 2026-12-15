// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.BrandingDto;
import org.tbounsiar.kanop.api.service.BrandingService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/branding")
@RequiredArgsConstructor
public class BrandingController {

    static final String ASSET_POLICY = ImageResponses.IMAGE_POLICY;

    private final BrandingService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public BrandingDto get() {
        return service.get();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/assets/{kind}")
    public ResponseEntity<byte[]> asset(@PathVariable String kind, @RequestParam(required = false) String v) {
        return ImageResponses.of(service.asset(kind), v, ImageResponses.Visibility.PUBLIC, ASSET_POLICY);
    }
}
