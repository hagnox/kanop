// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.management;

import org.springframework.boot.actuate.autoconfigure.web.server.ManagementPortType;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.core.env.Environment;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.context.support.WebApplicationContextUtils;

/**
 * The separate management server started on {@code KANOP_MANAGEMENT_PORT} (Spring Boot's
 * {@code management.server.port}): the only place the Prometheus metrics are served.
 */
public final class ManagementServer {

    public static final String HEALTH = "/actuator/health";
    public static final String PROMETHEUS = "/actuator/prometheus";

    private static final String NAMESPACE = "management";

    private ManagementServer() {
    }

    /** Requests received by the management server, whatever their path. */
    public static RequestMatcher requests() {
        return request -> WebServerApplicationContext.hasServerNamespace(
                WebApplicationContextUtils.findWebApplicationContext(request.getServletContext()), NAMESPACE);
    }

    public static boolean separate(Environment environment) {
        return ManagementPortType.get(environment) == ManagementPortType.DIFFERENT;
    }

    // The same port as the server would serve the metrics on the public port; -1 would remove the actuator,
    // health probes included. Refused before the schema is migrated, like the other settings.
    public static void requireSeparatePort(Environment environment) {
        String port = environment.getProperty("management.server.port");
        if (port == null || port.isBlank() || separate(environment)) {
            return;
        }
        throw new IllegalStateException("KANOP_MANAGEMENT_PORT (management.server.port=" + port
                + ") must be a free port other than the server port ("
                + environment.getProperty("server.port", "8080") + "); leave it unset to serve no metrics");
    }
}
