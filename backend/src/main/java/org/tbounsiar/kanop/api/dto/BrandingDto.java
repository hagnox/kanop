// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.Map;
import org.tbounsiar.kanop.api.model.BrandingAssetKind;

// Read by anyone, before login too: only what every visitor of the login page sees. brandColor null keeps the
// Kanop theme colour; an asset is null when it is not set.
public record BrandingDto(String productName, String brandColor, String loginMessage, BrandingAssetDto logoDark,
                          BrandingAssetDto logoLight, BrandingAssetDto favicon) {

    public static BrandingDto of(BrandingSettings settings, Map<BrandingAssetKind, StoredImage> assets,
                                 String assetBase) {
        return new BrandingDto(settings.productNameOrDefault(), settings.brandColor(), settings.loginMessage(),
                asset(assets, BrandingAssetKind.LOGO_DARK, assetBase),
                asset(assets, BrandingAssetKind.LOGO_LIGHT, assetBase),
                asset(assets, BrandingAssetKind.FAVICON, assetBase));
    }

    private static BrandingAssetDto asset(Map<BrandingAssetKind, StoredImage> assets, BrandingAssetKind kind,
                                          String base) {
        StoredImage image = assets.get(kind);
        return image == null ? null : BrandingAssetDto.of(base, kind, image);
    }
}
