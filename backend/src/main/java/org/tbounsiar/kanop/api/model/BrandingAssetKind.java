// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

// pathName is the {kind} segment of the asset URLs and the file name in the branding folder, without extension;
// itemName is the key of the item in the branding DTOs.
public enum BrandingAssetKind {
    LOGO_DARK("logo-dark", "logoDark", true),
    LOGO_LIGHT("logo-light", "logoLight", true),
    FAVICON("favicon", "favicon", false);

    private final String pathName;
    private final String itemName;
    private final boolean logo;

    BrandingAssetKind(String pathName, String itemName, boolean logo) {
        this.pathName = pathName;
        this.itemName = itemName;
        this.logo = logo;
    }

    public String pathName() {
        return pathName;
    }

    public String itemName() {
        return itemName;
    }

    public boolean isLogo() {
        return logo;
    }

    // Logos may be PNG or SVG, the favicon PNG only.
    public List<String> fileNames() {
        return logo ? List.of(pathName + ".png", pathName + ".svg") : List.of(pathName + ".png");
    }

    public static Optional<BrandingAssetKind> fromPath(String pathName) {
        return Arrays.stream(values()).filter(kind -> kind.pathName.equals(pathName)).findFirst();
    }
}
