// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collections;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.tbounsiar.kanop.api.dto.BrandingDto;
import org.tbounsiar.kanop.api.dto.BrandingItemDto;
import org.tbounsiar.kanop.api.dto.BrandingSettings;
import org.tbounsiar.kanop.api.dto.StoredImage;
import org.tbounsiar.kanop.api.model.BrandingAssetKind;

/**
 * What the branding folder gave at startup: the settings and files that passed the checks (null or absent = the
 * Kanop default), where each item comes from, and the folder itself (null when none is configured). mailLogo: the
 * mail-sized PNG copy of the light logo, null when mails carry no logo.
 */
public record LoadedBranding(String folder, String folderError, BrandingSettings settings,
                             Map<BrandingAssetKind, StoredImage> assets, byte[] mailLogo,
                             Map<String, BrandingItemDto> items, List<String> ignoredKeys) {

    public static final String PRODUCT_NAME = "productName";
    public static final String BRAND_COLOR = "brandColor";
    public static final String LOGIN_MESSAGE = "loginMessage";
    public static final List<String> SETTINGS = List.of(PRODUCT_NAME, BRAND_COLOR, LOGIN_MESSAGE);

    public static final LoadedBranding NONE = new LoadedBranding(null, null, BrandingSettings.DEFAULTS, Map.of(),
            null, unsetItems(), List.of());

    public LoadedBranding {
        assets = assets.isEmpty() ? Map.of() : Collections.unmodifiableMap(new EnumMap<>(assets));
        items = Collections.unmodifiableMap(new LinkedHashMap<>(items));
        ignoredKeys = List.copyOf(ignoredKeys);
    }

    static LoadedBranding unreadable(String folder, String error) {
        return new LoadedBranding(folder, error, BrandingSettings.DEFAULTS, Map.of(), null, unsetItems(),
                List.of());
    }

    // Every item, in display order.
    static Map<String, BrandingItemDto> unsetItems() {
        Map<String, BrandingItemDto> items = new LinkedHashMap<>();
        SETTINGS.forEach(name -> items.put(name, BrandingItemDto.UNSET));
        for (BrandingAssetKind kind : BrandingAssetKind.values()) {
            items.put(kind.itemName(), BrandingItemDto.UNSET);
        }
        return items;
    }

    public String productName() {
        return settings.productNameOrDefault();
    }

    public Optional<StoredImage> asset(BrandingAssetKind kind) {
        return Optional.ofNullable(assets.get(kind));
    }

    public BrandingDto dto(String assetBase) {
        return BrandingDto.of(settings, assets, assetBase);
    }
}
