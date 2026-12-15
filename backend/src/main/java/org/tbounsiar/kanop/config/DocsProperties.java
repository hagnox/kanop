// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * url: base address of the product documentation (KANOP_DOCS_URL), the folder holding the en/ and fr/ pages;
 * blank = no documentation links. Only http and https addresses are kept: the browser follows it as a link.
 * {version} in it becomes the minor version of this server (0.17), or next when the server does not know its version
 * (run from the sources), so that each instance opens the documentation of its own version.
 * drawio.url: address of the draw.io editor embedded by project pages (KANOP_DOCS_DRAWIO_URL), checked at startup
 * by {@link org.tbounsiar.kanop.config.security.DrawioOrigin}; blank = draw.io off.
 */
@ConfigurationProperties("kanop.docs")
public record DocsProperties(String url, @DefaultValue Drawio drawio) {

    private static final Pattern MINOR = Pattern.compile("^(\\d+\\.\\d+)\\.");

    public record Drawio(String url) {
    }

    public DocsProperties {
        url = VersionedUrl.resolve(url, docsVersion(VersionedUrl.serverVersion()));
        drawio = drawio == null ? new Drawio(null) : drawio;
    }

    // The site serves each minor version under /X.Y/; it sends the latest release to its root and a version newer than
    // every release to /next/, so the minor alone is enough.
    static String docsVersion(String implementationVersion) {
        Matcher minor = MINOR.matcher(implementationVersion == null ? "" : implementationVersion);
        return minor.find() ? minor.group(1) : "next";
    }
}
