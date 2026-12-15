// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import org.tbounsiar.kanop.scripting.config.GlobalSettings;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;

// A secret NAME declared in kanop-scripting.json is read from the environment variable
// KANOP_SCRIPT_SECRET_<NAME> only, never from Spring properties, so a config file cannot reach the
// datasource, SSO or admin credentials. Values are injected into outbound requests to the hosts the
// secret is bound to only, and masked (exact value only) in everything handed back to the script, its
// errors and its logs. Endpoint files verify callers with KANOP_ENDPOINT_SECRET_<NAME>: another
// namespace, so no script can have an endpoint's signing secret injected, whatever host it is bound to.
public final class SecretValues {

    static final String MASK = "[secret]";

    public static final String ENV_PREFIX = "KANOP_SCRIPT_SECRET_";
    public static final String ENDPOINT_ENV_PREFIX = "KANOP_ENDPOINT_SECRET_";

    private final GlobalSettings settings;
    private final List<String> used = new ArrayList<>();

    // Value of KANOP_SCRIPT_SECRET_<name>, or null when unset or blank.
    static String environment(String name) {
        return variable(ENV_PREFIX + name);
    }

    // Value of KANOP_ENDPOINT_SECRET_<name>, or null when unset or blank.
    public static String endpointSecret(String name) {
        return variable(ENDPOINT_ENV_PREFIX + name);
    }

    private static String variable(String name) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? null : value;
    }

    public SecretValues(GlobalSettings settings) {
        this.settings = settings;
    }

    String value(String name, URI destination) {
        if (name == null || !settings.isDeclared(name)) {
            throw new ScriptFailure(Reason.HOST_ERROR, "SECRET_NOT_DECLARED: " + name);
        }
        if (!settings.maySend(name, destination)) {
            throw new ScriptFailure(Reason.HOST_ERROR, "SECRET_NOT_ALLOWED: " + name + " to " + destination.getHost());
        }
        String value = environment(name);
        if (value == null) {
            throw new ScriptFailure(Reason.HOST_ERROR, "SECRET_NOT_AVAILABLE: " + name);
        }
        used.add(value);
        return value;
    }

    public String mask(String text) {
        if (text == null) {
            return null;
        }
        String masked = text;
        for (String value : used) {
            masked = masked.replace(value, MASK);
        }
        return masked;
    }
}
