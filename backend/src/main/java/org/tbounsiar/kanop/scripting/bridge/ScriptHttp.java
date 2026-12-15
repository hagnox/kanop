// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.graalvm.polyglot.HostAccess.Export;
import org.graalvm.polyglot.Value;
import org.tbounsiar.kanop.common.net.AddressGuard;
import org.tbounsiar.kanop.common.net.RemoteFetchException;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scripting.config.AllowedHost;
import org.tbounsiar.kanop.scripting.config.GlobalSettings;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

// kanop.http.request({method, url, headers, body, auth: {secret, scheme, header}}) →
// {status, headers, body}. Hosts must be allowlisted and resolve to an allowed address (public, or also
// internal for an internal host), which the request is then pinned to; secrets are added by Kanop, only
// for the hosts they are bound to, and never readable.
public final class ScriptHttp {

    private static final Set<String> METHODS = Set.of("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD");
    private static final Set<String> REQUEST_KEYS = Set.of("method", "url", "headers", "body", "auth");
    private static final Set<String> AUTH_KEYS = Set.of("secret", "scheme", "header");
    private static final int MAX_REQUEST_BYTES = 1024 * 1024;

    private final JsonCodec codec;
    private final GlobalSettings settings;
    private final ScriptHttpTransport transport;
    private final AddressGuard guard;
    private final SecretValues secrets;
    private final KanopProperties.Scripting.Limits limits;
    private final Clock clock;
    private final Instant deadline;

    ScriptHttp(JsonCodec codec, GlobalSettings settings, ScriptHttpTransport transport, AddressGuard guard,
               SecretValues secrets, KanopProperties.Scripting.Limits limits, Clock clock, Instant deadline) {
        this.codec = codec;
        this.settings = settings;
        this.transport = transport;
        this.guard = guard;
        this.secrets = secrets;
        this.limits = limits;
        this.clock = clock;
        this.deadline = deadline;
    }

    @Export
    public Value request(Value options) {
        JsonNode spec = codec.fromScript(options);
        if (!spec.isObject()) {
            throw KanopBridge.invalid("http.request needs an options object");
        }
        for (String key : spec.propertyNames()) {
            if (!REQUEST_KEYS.contains(key)) {
                throw KanopBridge.invalid("unknown http option " + key);
            }
        }
        String method = text(spec, "method", "GET").toUpperCase(Locale.ROOT);
        if (!METHODS.contains(method)) {
            throw KanopBridge.invalid("unsupported method " + method);
        }
        URI uri = uri(text(spec, "url", null));
        if (!settings.allows(uri)) {
            throw new ScriptFailure(Reason.HOST_ERROR, "HTTP_HOST_NOT_ALLOWED: " + uri.getHost());
        }
        Map<String, String> headers = headers(spec.get("headers"));
        byte[] body = body(spec.get("body"), headers);
        if (spec.has("auth")) {
            authorize(spec.get("auth"), uri, headers);
        }
        long callDeadline = System.nanoTime() + timeout().toNanos();
        InetAddress address = address(uri, callDeadline);
        ScriptHttpTransport.Response response;
        try {
            response = transport.send(new ScriptHttpTransport.Request(method, uri, address, Map.copyOf(headers), body,
                    left(callDeadline)), limits.httpMaxResponseBytes());
        } catch (ScriptHttpTransport.ResponseTooLargeException exception) {
            throw new ScriptFailure(Reason.HOST_ERROR, "HTTP_RESPONSE_TOO_LARGE");
        } catch (ScriptHttpTransport.HttpTimeoutException exception) {
            throw new ScriptFailure(Reason.HOST_ERROR, "HTTP_TIMEOUT");
        } catch (IOException | IllegalArgumentException exception) {
            throw new ScriptFailure(Reason.HOST_ERROR, "HTTP_REQUEST_FAILED: " + exception.getClass().getSimpleName());
        }
        return codec.toScript(result(response));
    }

    // The configured HTTP timeout, never beyond what is left of the run (a sync hook run is itself
    // bounded by the sync timeout).
    private Duration timeout() {
        Duration left = Duration.between(Instant.now(clock), deadline);
        if (left.toMillis() <= 0) {
            throw new ScriptFailure(Reason.TIMEOUT, "Time limit exceeded");
        }
        return left.compareTo(limits.httpTimeout()) < 0 ? left : limits.httpTimeout();
    }

    private InetAddress address(URI uri, long callDeadline) {
        AddressGuard.Scope scope = settings.isInternal(uri) ? AddressGuard.Scope.INTERNAL : AddressGuard.Scope.PUBLIC;
        try {
            return guard.resolve(uri.getHost(), scope, callDeadline);
        } catch (RemoteFetchException exception) {
            throw switch (exception.getReason()) {
                case TIMEOUT -> new ScriptFailure(Reason.HOST_ERROR, "HTTP_TIMEOUT");
                case UNRESOLVED -> new ScriptFailure(Reason.HOST_ERROR, "HTTP_HOST_UNRESOLVED: " + uri.getHost());
                default -> new ScriptFailure(Reason.HOST_ERROR, "HTTP_ADDRESS_NOT_ALLOWED: " + uri.getHost());
            };
        }
    }

    private static Duration left(long callDeadline) {
        long left = callDeadline - System.nanoTime();
        if (left <= 0) {
            throw new ScriptFailure(Reason.HOST_ERROR, "HTTP_TIMEOUT");
        }
        return Duration.ofNanos(left);
    }

    private ObjectNode result(ScriptHttpTransport.Response response) {
        ObjectNode result = codec.mapper().createObjectNode();
        result.put("status", response.status());
        ObjectNode headers = result.putObject("headers");
        response.headers().forEach((name, value) -> {
            if (!name.equals("set-cookie")) {
                headers.put(name, secrets.mask(value));
            }
        });
        String text = secrets.mask(new String(response.body(), StandardCharsets.UTF_8));
        String type = response.headers().getOrDefault("content-type", "");
        if (type.contains("json") && !text.isBlank()) {
            try {
                result.set("body", codec.mapper().readTree(text));
                return result;
            } catch (RuntimeException exception) {
                // Not valid JSON despite the content type: handed over as text.
            }
        }
        result.put("body", text);
        return result;
    }

    private void authorize(JsonNode auth, URI uri, Map<String, String> headers) {
        if (!auth.isObject()) {
            throw KanopBridge.invalid("auth must be an object");
        }
        for (String key : auth.propertyNames()) {
            if (!AUTH_KEYS.contains(key)) {
                throw KanopBridge.invalid("unknown auth option " + key);
            }
        }
        String value = secrets.value(text(auth, "secret", null), uri);
        String scheme = text(auth, "scheme", "Bearer");
        String header = text(auth, "header", "Authorization");
        headers.put(header, scheme.isBlank() ? value : scheme + " " + value);
    }

    private Map<String, String> headers(JsonNode node) {
        Map<String, String> headers = new LinkedHashMap<>();
        if (node == null || node.isNull()) {
            return headers;
        }
        if (!node.isObject()) {
            throw KanopBridge.invalid("headers must be an object");
        }
        for (String name : node.propertyNames()) {
            JsonNode value = node.get(name);
            if (!value.isString()) {
                throw KanopBridge.invalid("header values must be strings");
            }
            headers.put(name, value.stringValue());
        }
        return headers;
    }

    private byte[] body(JsonNode node, Map<String, String> headers) {
        if (node == null || node.isNull()) {
            return null;
        }
        byte[] content;
        if (node.isString()) {
            content = node.stringValue().getBytes(StandardCharsets.UTF_8);
        } else {
            boolean typed = headers.keySet().stream().anyMatch(name -> name.equalsIgnoreCase("content-type"));
            if (!typed) {
                headers.put("Content-Type", "application/json");
            }
            content = codec.mapper().writeValueAsString(node).getBytes(StandardCharsets.UTF_8);
        }
        if (content.length > MAX_REQUEST_BYTES) {
            throw KanopBridge.invalid("request body larger than 1 MB");
        }
        return content;
    }

    private static URI uri(String url) {
        if (url == null) {
            throw KanopBridge.invalid("url is required");
        }
        try {
            URI uri = new URI(url);
            if (!uri.isAbsolute() || uri.getHost() == null || uri.getRawUserInfo() != null) {
                throw KanopBridge.invalid("url must be absolute, with a host name and without credentials");
            }
            if (AllowedHost.isIpLiteral(uri.getHost())) {
                throw new ScriptFailure(Reason.HOST_ERROR, "HTTP_HOST_NOT_ALLOWED: IP addresses are refused");
            }
            return uri;
        } catch (URISyntaxException exception) {
            throw KanopBridge.invalid("malformed url");
        }
    }

    private static String text(JsonNode node, String key, String fallback) {
        JsonNode value = node.get(key);
        if (value == null || value.isNull()) {
            return fallback;
        }
        if (!value.isString()) {
            throw KanopBridge.invalid(key + " must be a string");
        }
        return value.stringValue();
    }
}
