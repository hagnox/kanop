// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import java.util.Locale;

/**
 * An address configured for a link the browser follows: only http and https are kept, {version} becomes a version
 * computed from this server's own version, trailing slashes are dropped.
 */
final class VersionedUrl {

    static final String VERSION_PLACEHOLDER = "{version}";

    private VersionedUrl() {
    }

    /** The resolved address, or null when the configured one is blank or not http(s). */
    static String resolve(String configured, String version) {
        String trimmed = configured == null ? "" : configured.strip();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://") || lower.startsWith("http://")
                ? trimmed.replace(VERSION_PLACEHOLDER, version).replaceAll("/+$", "")
                : null;
    }

    static String serverVersion() {
        return VersionedUrl.class.getPackage().getImplementationVersion();
    }
}
