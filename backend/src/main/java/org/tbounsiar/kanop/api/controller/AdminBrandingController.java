// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.BrandingSetupDto;
import org.tbounsiar.kanop.api.service.BrandingService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

// Read only: the branding is set in the branding folder, never through the API.
@RestController
@RequestMapping("/api/v1/admin/branding")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminBrandingController {

    private final BrandingService service;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public BrandingSetupDto get() {
        return service.setup();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/assets/{kind}")
    public ResponseEntity<byte[]> asset(@PathVariable String kind, @RequestParam(required = false) String v) {
        return ImageResponses.of(service.folderAsset(kind), v, ImageResponses.Visibility.PRIVATE,
                BrandingController.ASSET_POLICY);
    }
}
