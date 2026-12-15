// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * dir: folder holding branding.json and the logo and favicon files (KANOP_BRANDING_DIR); unset or blank = no
 * branding. Read once at startup: a change needs a restart.
 */
@ConfigurationProperties("kanop.branding")
public record BrandingProperties(String dir) {
}
