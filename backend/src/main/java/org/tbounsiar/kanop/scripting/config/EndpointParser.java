// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpMethod;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.scripting.bridge.SecretValues;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.Auth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.BearerSecretAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.HmacAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.KanopAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.RateLimit;

// Endpoint-specific parts of an endpoints/<name>.json file (S7): path, methods, auth, rate limit.
final class EndpointParser {

    static final Set<String> KEYS = Set.of("name", "description", "path", "methods", "auth", "runAs",
            "maxBodyBytes", "schema", "rateLimit", "limits", "script");
    static final int DEFAULT_MAX_BODY = 64 * 1024;
    static final int MAX_BODY = 1024 * 1024;

    private static final Pattern SEGMENT = Pattern.compile("[A-Za-z0-9._~-]+|\\{[A-Za-z][A-Za-z0-9]{0,31}}");
    private static final Pattern SECRET = Pattern.compile("\\$\\{([A-Z][A-Z0-9_]{0,63})}");
    private static final Set<HttpMethod> METHODS = Set.of(HttpMethod.GET, HttpMethod.POST, HttpMethod.PUT,
            HttpMethod.PATCH, HttpMethod.DELETE);
    private static final Set<String> HMAC_ALGORITHMS = Set.of("HmacSHA256", "HmacSHA384", "HmacSHA512");
    private static final PathPatternParser PARSER = new PathPatternParser();

    private EndpointParser() {
    }

    static String path(ConfigNode node) throws ConfigException {
        String path = node.string("path").replaceAll("^/+", "").replaceAll("/+$", "");
        if (path.isEmpty()) {
            throw new ConfigException("path must not be empty");
        }
        for (String segment : path.split("/")) {
            if (!SEGMENT.matcher(segment).matches()) {
                throw new ConfigException("invalid path segment " + segment
                        + ": use letters, digits, ._~- or a {variable}");
            }
        }
        return path;
    }

    static PathPattern pattern(String path) {
        return PARSER.parse(EndpointDefinition.PREFIX + path);
    }

    // Two templates with the same shape would make routing depend on file order.
    static String shape(String path) {
        return path.replaceAll("\\{[^}]+}", "{}");
    }

    static Set<HttpMethod> methods(ConfigNode node) throws ConfigException {
        Set<HttpMethod> methods = new LinkedHashSet<>();
        for (String value : node.strings("methods")) {
            HttpMethod method = HttpMethod.valueOf(value.toUpperCase(Locale.ROOT));
            if (!METHODS.contains(method)) {
                throw new ConfigException("unsupported method " + value);
            }
            methods.add(method);
        }
        if (methods.isEmpty()) {
            throw new ConfigException("methods must list at least one of GET, POST, PUT, PATCH, DELETE");
        }
        return Set.copyOf(methods);
    }

    static Auth auth(ConfigNode node, String path) throws ConfigException {
        if (!node.has("auth")) {
            throw new ConfigException("missing auth: every endpoint declares kanop, hmac or bearer-secret");
        }
        ConfigNode auth = node.object("auth", Set.of("type", "format", "roles", "header", "algorithm", "prefix",
                "encoding", "secret", "timestampHeader", "toleranceSeconds", "allowedIps"));
        String type = auth.string("type");
        return switch (type) {
            case "kanop" -> kanop(auth, path);
            case "hmac" -> hmac(auth);
            case "bearer-secret" -> bearer(auth);
            default -> throw new ConfigException("auth.type must be kanop, hmac or bearer-secret");
        };
    }

    private static Auth kanop(ConfigNode auth, String path) throws ConfigException {
        only(auth, "type", "roles");
        Set<ProjectRole> roles = EnumSet.noneOf(ProjectRole.class);
        for (String role : auth.strings("roles")) {
            try {
                roles.add(ProjectRole.valueOf(role));
            } catch (IllegalArgumentException exception) {
                throw new ConfigException("unknown role " + role);
            }
        }
        if (!roles.isEmpty() && !path.contains("{" + EndpointDefinition.PROJECT_KEY + "}")) {
            throw new ConfigException("auth.roles needs a {projectKey} path variable");
        }
        return new KanopAuth(Set.copyOf(roles));
    }

    private static Auth hmac(ConfigNode auth) throws ConfigException {
        String format = auth.has("format") ? auth.string("format") : "kanop";
        if (format.equals("github")) {
            return github(auth);
        }
        if (!format.equals("kanop")) {
            throw new ConfigException("auth.format must be kanop or github");
        }
        only(auth, "type", "format", "header", "algorithm", "prefix", "encoding", "secret", "timestampHeader",
                "toleranceSeconds");
        String algorithm = auth.has("algorithm") ? auth.string("algorithm") : "HmacSHA256";
        if (!HMAC_ALGORITHMS.contains(algorithm)) {
            throw new ConfigException("auth.algorithm must be one of " + String.join(", ", HMAC_ALGORITHMS));
        }
        String encoding = auth.has("encoding") ? auth.string("encoding") : "hex";
        if (!encoding.equals("hex") && !encoding.equals("base64")) {
            throw new ConfigException("auth.encoding must be hex or base64");
        }
        if (!auth.has("timestampHeader")) {
            throw new ConfigException("missing auth.timestampHeader: an hmac signature covers a timestamp, so that "
                    + "a captured request cannot be sent again");
        }
        String timestampHeader = auth.string("timestampHeader");
        long tolerance = auth.number("toleranceSeconds", 1, 3600, 300);
        return new HmacAuth(HmacAuth.Format.KANOP, auth.string("header"), algorithm,
                auth.has("prefix") ? auth.node().get("prefix").asString() : "", encoding.equals("base64"), secret(auth),
                timestampHeader, tolerance);
    }

    // GitHub fixes the header, algorithm and encoding.
    private static Auth github(ConfigNode auth) throws ConfigException {
        for (String key : List.of("header", "algorithm", "prefix", "encoding", "timestampHeader", "toleranceSeconds")) {
            if (auth.has(key)) {
                throw new ConfigException("auth." + key + " does not apply to format github, which signs the body "
                        + "with " + HmacAuth.GITHUB_HEADER);
            }
        }
        only(auth, "type", "format", "secret");
        return HmacAuth.github(secret(auth));
    }

    // Only the body is signed in the GitHub format: nothing else of the request may change what the script does.
    static void checkGithub(String path, Set<HttpMethod> methods) throws ConfigException {
        if (path.contains("{")) {
            throw new ConfigException("format github takes no path variables: only the body is signed");
        }
        if (!methods.equals(Set.of(HttpMethod.POST))) {
            throw new ConfigException("format github accepts POST only: GitHub posts its deliveries");
        }
    }

    private static Auth bearer(ConfigNode auth) throws ConfigException {
        only(auth, "type", "secret", "allowedIps");
        Set<String> ips = new LinkedHashSet<>();
        for (String ip : auth.strings("allowedIps")) {
            if (!AllowedHost.isIpLiteral(ip.contains(":") ? "[" + ip + "]" : ip)) {
                throw new ConfigException("allowedIps entries must be IP addresses: " + ip);
            }
            try {
                ips.add(InetAddress.getByName(ip).getHostAddress());
            } catch (UnknownHostException exception) {
                throw new ConfigException("invalid IP address " + ip);
            }
        }
        return new BearerSecretAuth(secret(auth), Set.copyOf(ips));
    }

    // "${NAME}" → NAME, read from KANOP_ENDPOINT_SECRET_NAME, which must be set.
    private static String secret(ConfigNode auth) throws ConfigException {
        Matcher matcher = SECRET.matcher(auth.string("secret"));
        if (!matcher.matches()) {
            throw new ConfigException("auth.secret must be ${NAME} (upper-case letters, digits, _)");
        }
        String name = matcher.group(1);
        if (SecretValues.endpointSecret(name) == null) {
            throw new ConfigException("secret " + SecretValues.ENDPOINT_ENV_PREFIX + name + " is not set");
        }
        return name;
    }

    static int maxBody(ConfigNode node) throws ConfigException {
        return (int) node.number("maxBodyBytes", 0, MAX_BODY, DEFAULT_MAX_BODY);
    }

    static RateLimit rateLimit(ConfigNode node) throws ConfigException {
        if (!node.has("rateLimit")) {
            return null;
        }
        ConfigNode rate = node.object("rateLimit", Set.of("requests", "perSeconds"));
        return new RateLimit((int) rate.number("requests", 1, 10_000, 60), rate.number("perSeconds", 1, 86_400, 60));
    }

    private static void only(ConfigNode auth, String... keys) throws ConfigException {
        auth.allowOnly(Set.of(keys));
    }
}
