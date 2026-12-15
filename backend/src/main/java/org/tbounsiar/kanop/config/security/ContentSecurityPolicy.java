// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.net.URI;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * The application's Content-Security-Policy, computed once at startup. At the root it is
 * {@link SecurityHeaders#APPLICATION_POLICY}. Under a base path, 'self' would allow any path of the origin, which other
 * applications may share, so every 'self' becomes the Kanop address with a trailing '/' (a prefix match of the path).
 * Browsers ignore the path once a request was redirected (CSP 3, "does url match expression"), so it only narrows
 * direct loads. A configured draw.io editor ({@link DrawioOrigin}) adds its origin to frame-src.
 */
@Slf4j
@Component
public class ContentSecurityPolicy {

    private static final String SELF = "'self'";
    // CSP 3 host-part: labels of letters, digits and '-'. IP literals are outside it (a strict browser would refuse
    // every file), so they keep 'self'.
    private static final Pattern SOURCE_HOST = Pattern.compile("[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*");
    private static final Pattern IPV4 = Pattern.compile("\\d{1,3}(\\.\\d{1,3}){3}");

    private final String application;

    public ContentSecurityPolicy(KanopProperties properties, DrawioOrigin drawio) {
        this.application = applicationPolicy(properties, withFrames(drawio.origin()));
    }

    /** The policy of every security filter chain. */
    public String application() {
        return application;
    }

    // Without frame-src, frames fall back to default-src 'self'; the list keeps it.
    private static String withFrames(String drawioOrigin) {
        return drawioOrigin == null ? SecurityHeaders.APPLICATION_POLICY
                : SecurityHeaders.APPLICATION_POLICY + "; frame-src " + SELF + " " + drawioOrigin;
    }

    private static String applicationPolicy(KanopProperties properties, String policy) {
        String contextPath = properties.contextPath();
        if (contextPath.isEmpty()) {
            return policy;
        }
        URI address = URI.create(properties.publicBaseUrl());
        String host = address.getHost() == null ? "" : address.getHost().replaceFirst("\\.$", "");
        Optional<String> refusal = refusal(host);
        if (refusal.isPresent()) {
            log.warn("Kanop is served under {}, but the host of kanop.public-url (KANOP_PUBLIC_URL) is {}: the content"
                    + " security policy keeps 'self', which allows every path of the origin", contextPath,
                    refusal.get());
            return policy;
        }
        String port = address.getPort() == -1 ? "" : ":" + address.getPort();
        String source = address.getScheme().toLowerCase(Locale.ROOT) + "://" + host + port + contextPath + "/";
        return policy.replace(SELF, source);
    }

    static Optional<String> refusal(String host) {
        if (host.startsWith("[")) {
            return Optional.of("an IPv6 address");
        }
        if (IPV4.matcher(host).matches()) {
            return Optional.of("an IPv4 address");
        }
        if (!SOURCE_HOST.matcher(host).matches()) {
            return Optional.of("not a host name a policy source can name");
        }
        return Optional.empty();
    }
}
