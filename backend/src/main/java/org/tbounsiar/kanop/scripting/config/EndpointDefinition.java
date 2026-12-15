// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.util.Set;
import org.springframework.http.HttpMethod;
import org.springframework.web.util.pattern.PathPattern;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.scripting.engine.ScriptDefinition;
import org.tbounsiar.kanop.scripting.engine.ScriptLimits;

// endpoints/<name>.json. runAs null = the caller (kanop auth only).
public record EndpointDefinition(String name, String path, PathPattern pattern, Set<HttpMethod> methods, Auth auth,
                                 String runAs, int maxBodyBytes, JsonSchemaCheck schema, RateLimit rateLimit,
                                 ScriptDefinition script, ScriptLimits limits) {

    public static final String PREFIX = "/api/v1/ext/";
    public static final String PROJECT_KEY = "projectKey";

    public sealed interface Auth permits KanopAuth, HmacAuth, BearerSecretAuth {
    }

    // Session or bearer token through the application chain; roles are checked in the project of the
    // {projectKey} path variable.
    public record KanopAuth(Set<ProjectRole> roles) implements Auth {
    }

    // KANOP: signature of the timestamp, method, path, query string and raw body (EndpointSignatures); the
    // timestamp header is required so that every signed request is accepted once. GITHUB: X-Hub-Signature-256
    // over the raw body only, no timestamp (timestampHeader null), each body accepted once (EndpointDeliveries).
    public record HmacAuth(Format format, String header, String algorithm, String prefix, boolean base64,
                           String secret, String timestampHeader, long toleranceSeconds) implements Auth {

        public static final String GITHUB_HEADER = "X-Hub-Signature-256";

        public enum Format {
            KANOP, GITHUB
        }

        static HmacAuth github(String secret) {
            return new HmacAuth(Format.GITHUB, GITHUB_HEADER, "HmacSHA256", "sha256=", false, secret, null, 0);
        }

        public boolean github() {
            return format == Format.GITHUB;
        }
    }

    public record BearerSecretAuth(String secret, Set<String> allowedIps) implements Auth {
    }

    // requests per perSeconds, per caller.
    public record RateLimit(int requests, long perSeconds) {
    }
}
