// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;

// kanop-scripting.json. internalHosts are allowed hosts that may resolve to the operator's own networks;
// the other allowed hosts must resolve to public addresses. secrets maps each variable name scripts may
// ask Kanop to inject to the host names it may be sent to (empty: none).
public record GlobalSettings(List<AllowedHost> allowedHosts, List<AllowedHost> internalHosts,
                             Map<String, Set<String>> secrets, ScriptLimits limits) {

    public static GlobalSettings empty(ScriptLimits limits) {
        return new GlobalSettings(List.of(), List.of(), Map.of(), limits);
    }

    public boolean allows(URI uri) {
        return isInternal(uri) || allowedHosts.stream().anyMatch(host -> host.allows(uri));
    }

    public boolean isInternal(URI uri) {
        return internalHosts.stream().anyMatch(host -> host.allows(uri));
    }

    public boolean isDeclared(String secret) {
        return secrets.containsKey(secret);
    }

    public boolean maySend(String secret, URI uri) {
        return uri.getHost() != null
                && secrets.getOrDefault(secret, Set.of()).contains(uri.getHost().toLowerCase(Locale.ROOT));
    }
}
