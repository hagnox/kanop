// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * url: address of the source code of the running version (KANOP_SOURCE_CODE_URL), linked from the user menu so that
 * every user of the instance can get it (AGPL-3.0 section 13). {version} in it becomes the release tag of this server
 * (v0.17.0), or main when the server does not know its version (run from the sources). An instance that runs modified
 * code points it to the source of that code. Only http and https addresses are kept; anything else falls back to the
 * public repository, so the link never disappears.
 */
@ConfigurationProperties("kanop.source-code")
public record SourceCodeProperties(String url) {

    static final String DEFAULT_URL = "https://github.com/hagnox/kanop/tree/{version}";

    private static final Pattern RELEASE = Pattern.compile("^\\d+\\.\\d+\\.\\d+(-[0-9A-Za-z.]+)?$");

    public SourceCodeProperties {
        String ref = sourceRef(VersionedUrl.serverVersion());
        String configured = VersionedUrl.resolve(url, ref);
        url = configured != null ? configured : VersionedUrl.resolve(DEFAULT_URL, ref);
    }

    // Releases are tagged v<version>; a build that is not a release (a snapshot, a local build without a jar
    // manifest) has no tag, so its link opens the main branch.
    static String sourceRef(String implementationVersion) {
        return implementationVersion != null && RELEASE.matcher(implementationVersion).matches()
                && !implementationVersion.endsWith("-SNAPSHOT") ? "v" + implementationVersion : "main";
    }
}
