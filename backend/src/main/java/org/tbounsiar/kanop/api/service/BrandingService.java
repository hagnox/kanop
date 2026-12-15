// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.dto.BrandingDto;
import org.tbounsiar.kanop.api.dto.BrandingSetupDto;
import org.tbounsiar.kanop.api.dto.StoredImage;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.BrandingAssetKind;

// Instance-wide branding, set in the branding folder only. The reads are public: the login page shows the
// branding before anyone signs in. Administrators also see the folder as read, with its errors.
@Service
@RequiredArgsConstructor
public class BrandingService {

    public static final String ASSETS = "/api/v1/branding/assets/";
    public static final String ADMIN_ASSETS = "/api/v1/admin/branding/assets/";

    private final BrandingStore store;

    @PreAuthorize("permitAll()")
    public BrandingDto get() {
        return store.loaded().dto(ASSETS);
    }

    @PreAuthorize("permitAll()")
    public StoredImage asset(String kind) {
        return image(store.loaded(), kind);
    }

    @PreAuthorize("hasRole('ADMIN')")
    public BrandingSetupDto setup() {
        LoadedBranding folder = store.loaded();
        return new BrandingSetupDto(folder.folder(), folder.folderError(),
                folder.dto(ADMIN_ASSETS), folder.items(), folder.ignoredKeys());
    }

    @PreAuthorize("hasRole('ADMIN')")
    public StoredImage folderAsset(String kind) {
        return image(store.loaded(), kind);
    }

    private static StoredImage image(LoadedBranding branding, String kind) {
        return BrandingAssetKind.fromPath(kind).flatMap(branding::asset)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.BRANDING_ASSET_NOT_FOUND));
    }
}
