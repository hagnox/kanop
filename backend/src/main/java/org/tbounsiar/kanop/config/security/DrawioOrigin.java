// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.config.DocsProperties;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * The origin of the draw.io editor that pages embed in an iframe, from kanop.docs.drawio.url: blank turns draw.io
 * off, anything Kanop cannot frame safely stops the start. Only an origin is kept: the content security policy
 * allows it in frame-src and the browser checks every message of the editor against it.
 */
@Component
public class DrawioOrigin {

    static final String PROPERTY = "kanop.docs.drawio.url (KANOP_DOCS_DRAWIO_URL)";

    private final String origin;

    public DrawioOrigin(DocsProperties docs, KanopProperties kanop) {
        this.origin = parse(docs.drawio().url(), kanop.publicBaseUrl());
    }

    /** The editor's origin, such as https://embed.diagrams.net; null when draw.io is off. */
    public String origin() {
        return origin;
    }

    // The configured value is never repeated in a message: a URL with user info would carry a password.
    static String parse(String configured, String kanopUrl) {
        if (configured == null || configured.isBlank()) {
            return null;
        }
        URI address;
        try {
            address = new URI(configured.strip());
        } catch (URISyntaxException exception) {
            throw refused("is not a valid URL");
        }
        String scheme = address.getScheme() == null ? "" : address.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http")) {
            throw refused("must be an https:// URL, such as https://embed.diagrams.net");
        }
        if (address.getRawUserInfo() != null) {
            throw refused("must not hold a user name or password");
        }
        if (address.getHost() == null) {
            throw refused("must name a host, such as https://embed.diagrams.net");
        }
        String path = address.getRawPath();
        if (path != null && !path.isEmpty() && !path.equals("/")) {
            throw refused("must be an origin without path: https://drawio.example.org, not"
                    + " https://drawio.example.org/drawio (serve the editor at the root of its own host name)");
        }
        if (address.getRawQuery() != null || address.getRawFragment() != null) {
            throw refused("must be an origin without query or fragment");
        }
        String host = address.getHost().toLowerCase(Locale.ROOT).replaceFirst("\\.$", "");
        Optional<String> unnamed = ContentSecurityPolicy.refusal(host);
        if (unnamed.isPresent()) {
            throw refused("names " + unnamed.get() + ", which a content security policy cannot allow; use a host"
                    + " name (localhost for a container on this machine)");
        }
        if (scheme.equals("http") && !host.equals("localhost") && !host.endsWith(".localhost")) {
            throw refused("must be an https:// URL; http:// is accepted only on localhost");
        }
        String result = origin(scheme, host, address.getPort());
        if (result.equals(kanopOrigin(kanopUrl))) {
            throw refused("must not be Kanop's own origin (kanop.public-url): an editor served from it would reach"
                    + " Kanop's session and pages; give draw.io its own host name or port");
        }
        return result;
    }

    private static String kanopOrigin(String kanopUrl) {
        URI address = URI.create(kanopUrl);
        String host = address.getHost() == null ? "" : address.getHost().toLowerCase(Locale.ROOT)
                .replaceFirst("\\.$", "");
        return origin(address.getScheme().toLowerCase(Locale.ROOT), host, address.getPort());
    }

    private static String origin(String scheme, String host, int port) {
        boolean defaultPort = port == -1 || (scheme.equals("https") && port == 443)
                || (scheme.equals("http") && port == 80);
        return scheme + "://" + host + (defaultPort ? "" : ":" + port);
    }

    private static IllegalStateException refused(String reason) {
        return new IllegalStateException(PROPERTY + " " + reason + ". Leave it empty to turn draw.io off.");
    }
}
