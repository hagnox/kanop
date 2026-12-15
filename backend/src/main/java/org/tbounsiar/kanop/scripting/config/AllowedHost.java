// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.net.URI;
import java.util.Arrays;
import java.util.regex.Pattern;
import org.tbounsiar.kanop.common.net.HostPattern;

// An http.allowedHosts or http.internalHosts entry, in the HostPattern syntax ("host", "host:port",
// "http://host[:port]"), limited to host names.
public record AllowedHost(HostPattern target) {

    private static final Pattern NUMERIC_LABEL = Pattern.compile("0x[0-9a-f]*|[0-9]+", Pattern.CASE_INSENSITIVE);

    static AllowedHost parse(String entry) throws ConfigException {
        HostPattern target;
        try {
            target = HostPattern.parse(entry);
        } catch (IllegalArgumentException exception) {
            throw new ConfigException("invalid allowed host " + entry);
        }
        if (isIpLiteral(target.host())) {
            throw new ConfigException("allowed hosts must be host names, not IP addresses: " + entry);
        }
        return new AllowedHost(target);
    }

    // Allowlist entries are host names: an address (IPv6, dotted, decimal or hex forms) is refused.
    public static boolean isIpLiteral(String host) {
        if (host.startsWith("[")) {
            return true;
        }
        return Arrays.stream(host.split("\\.")).allMatch(label -> NUMERIC_LABEL.matcher(label).matches());
    }

    public String host() {
        return target.host();
    }

    public boolean allows(URI uri) {
        return target.allows(uri);
    }
}
