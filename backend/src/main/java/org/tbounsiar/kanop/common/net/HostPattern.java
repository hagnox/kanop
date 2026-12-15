// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/**
 * An allowlist entry "host", "host:port" (https only) or "http://host[:port]" (plain http also allowed
 * for that host), IPv6 in brackets. Host names compare exactly, ignoring case. Without a port any port
 * is allowed; with one, only that port, the scheme's default port counting when a URL has none
 * (https://host matches host:443).
 */
public record HostPattern(boolean plainHttp, String host, int port) {

    public static final int ANY_PORT = -1;
    private static final String PLAIN_HTTP = "http://";
    private static final String HTTPS = "https://";

    /** Parses an entry; IllegalArgumentException when it is not a host with an optional port and scheme. */
    public static HostPattern parse(String entry) {
        String value = entry.strip().toLowerCase(Locale.ROOT);
        boolean plainHttp = value.startsWith(PLAIN_HTTP);
        String authority = plainHttp ? value.substring(PLAIN_HTTP.length())
                : value.startsWith(HTTPS) ? value.substring(HTTPS.length()) : value;
        if (authority.isEmpty() || authority.contains("/") || authority.contains("@") || authority.contains("*")
                || authority.contains("?") || authority.contains("#")) {
            throw new IllegalArgumentException("invalid host entry " + entry);
        }
        URI uri;
        try {
            uri = new URI("https://" + authority);
        } catch (URISyntaxException exception) {
            throw new IllegalArgumentException("invalid host entry " + entry, exception);
        }
        if (uri.getHost() == null || uri.getPort() == 0 || uri.getPort() > 65_535) {
            throw new IllegalArgumentException("invalid host entry " + entry);
        }
        return new HostPattern(plainHttp, uri.getHost(), uri.getPort());
    }

    /** The URL is https, or http for a plain-http entry, on this host and an allowed port. */
    public boolean allows(URI uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        return (scheme.equals("https") || (plainHttp && scheme.equals("http"))) && matchesAddress(uri);
    }

    /** Host and port only, whatever the scheme. */
    public boolean matchesAddress(URI uri) {
        return uri.getHost() != null && uri.getHost().toLowerCase(Locale.ROOT).equals(host)
                && (port == ANY_PORT || port == effectivePort(uri));
    }

    /** The explicit port of the URL, else 80 for http and 443 otherwise. */
    public static int effectivePort(URI uri) {
        if (uri.getPort() >= 0) {
            return uri.getPort();
        }
        return "http".equalsIgnoreCase(uri.getScheme()) ? 80 : 443;
    }
}
