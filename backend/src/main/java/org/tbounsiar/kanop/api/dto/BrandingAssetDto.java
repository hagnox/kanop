// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.BrandingAssetKind;

public record BrandingAssetDto(String url, String version, String mediaType) {

    // base: the public asset path, or the administrator one.
    public static BrandingAssetDto of(String base, BrandingAssetKind kind, StoredImage image) {
        String version = ContentVersion.of(image.hash());
        return new BrandingAssetDto(base + kind.pathName() + "?v=" + version, version, image.mediaType());
    }
}
