// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import java.util.Map;

// Administrators only. folder: the configured path (null when none); branding: what the folder gives, its
// files served by the administrator asset endpoint; items keyed by productName, brandColor, loginMessage,
// logoDark, logoLight, favicon.
public record BrandingSetupDto(String folder, String folderError,
                               BrandingDto branding, Map<String, BrandingItemDto> items,
                               List<String> ignoredKeys) {
}
