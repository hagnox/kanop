// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.config.BrandingProperties;

/** The branding folder as read at startup. */
@Component
public class BrandingStore {

    // Not final: the scenarios install the folder of their own.
    private LoadedBranding loaded;

    public BrandingStore(BrandingProperties properties, BrandingFolder folder) {
        this.loaded = folder.read(properties.dir());
    }

    public LoadedBranding loaded() {
        return loaded;
    }
}
