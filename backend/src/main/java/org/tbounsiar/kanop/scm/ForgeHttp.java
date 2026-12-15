// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URISyntaxException;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Stream;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.net.AddressGuard;
import org.tbounsiar.kanop.common.net.HostPattern;
import org.tbounsiar.kanop.common.net.PinnedHttp;
import org.tbounsiar.kanop.common.net.RemoteFetchException;
import org.tbounsiar.kanop.config.KanopProperties;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Outgoing forge API calls. A connection base URL is chosen by a project manager, so calls are kept
 * to the hosts allowed by the server configuration (kanop.scm.allowed-hosts and internal-hosts: exact
 * names, "host" for any port or "host:port" for one port), over https unless the entry is written
 * http://host[:port], to an address checked by the shared guard and pinned for the call (public, or also internal for an internal host), redirects never
 * followed, one deadline for the whole exchange, bounded response, and the forge's answer is reduced
 * to a Kanop error code (its body is never relayed).
 */
@Slf4j
@Component
public class ForgeHttp {

    private static final int MAX_RESPONSE_BYTES = 1_048_576;

    private final AddressGuard guard;
    private final PinnedHttp http;
    private final JsonMapper jsonMapper;
    private final Duration timeout;
    private final List<HostPattern> allowedHosts;
    private final List<HostPattern> internalHosts;

    public ForgeHttp(KanopProperties properties, AddressGuard guard, PinnedHttp http, JsonMapper jsonMapper) {
        KanopProperties.Scm scm = properties.scm();
        this.guard = guard;
        this.http = http;
        this.jsonMapper = jsonMapper;
        this.timeout = scm.httpTimeout();
        this.internalHosts = patterns(scm.internalHosts());
        this.allowedHosts = Stream.concat(patterns(scm.allowedHosts()).stream(), internalHosts.stream())
                .toList();
        if (scm.allowHttp()) {
            log.warn("kanop.scm.allow-http is no longer read: list the hosts reached over plain http as "
                    + "http://host in kanop.scm.allowed-hosts or kanop.scm.internal-hosts");
        }
    }

    /**
     * Canonical form of a base URL (scheme, host, port unless the scheme's default, path, no trailing
     * slash), or 400 SCM_BASE_URL_NOT_ALLOWED when it is malformed or outside the allowed hosts.
     */
    public String normalizeBaseUrl(String baseUrl) {
        URI uri;
        try {
            uri = new URI(baseUrl.strip());
        } catch (URISyntaxException exception) {
            throw notAllowed("The base URL is not a valid URL");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http")) {
            throw notAllowed("The base URL must use https");
        }
        if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null
                || uri.getRawFragment() != null) {
            throw notAllowed("The base URL must be scheme://host[:port][/path]");
        }
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        int port = HostPattern.effectivePort(uri);
        if (allowedHosts.stream().noneMatch(allowed -> allowed.matchesAddress(uri))) {
            throw notAllowed("The host " + host + " on port " + port
                    + " is not allowed on this server (kanop.scm.allowed-hosts)");
        }
        if (allowedHosts.stream().noneMatch(allowed -> allowed.allows(uri))) {
            throw notAllowed("The base URL must use https (plain http only for a host listed as http://"
                    + host + ")");
        }
        boolean defaultPort = port == (scheme.equals("http") ? 80 : 443);
        String path = uri.getRawPath() == null ? "" : uri.getRawPath().replaceAll("/+$", "");
        return scheme + "://" + host + (defaultPort ? "" : ":" + port) + path;
    }

    /**
     * A forge answer: the status, the JSON body of a 2xx answer (null otherwise or when empty) and the
     * headers (names in lower case, first value only).
     */
    public record ForgeResponse(int status, JsonNode body, Map<String, String> headers) {

        public ForgeResponse(int status, JsonNode body) {
            this(status, body, Map.of());
        }

        public boolean ok() {
            return status >= 200 && status <= 299;
        }

        public String header(String name) {
            return headers.get(name);
        }
    }

    /** GET of a JSON resource; the headers carry the credential and are never logged. */
    public JsonNode getJson(String url, Map<String, String> headers) {
        return require(exchange(HttpMethod.GET, url, headers, null));
    }

    /** POST of a JSON body, the answer reduced to a Kanop error unless it is 2xx. */
    public JsonNode postJson(String url, Map<String, String> headers, Object body) {
        return require(exchange(HttpMethod.POST, url, headers, body));
    }

    /**
     * Any call, for answers a provider interprets itself (e.g. "already exists"). Network errors,
     * oversized or unreadable 2xx bodies give 502 SCM_FORGE_UNAVAILABLE.
     */
    public ForgeResponse exchange(HttpMethod method, String url, Map<String, String> headers, Object body) {
        return exchange(method, url, headers, body, MAX_RESPONSE_BYTES, false);
    }

    /**
     * A GET whose answer may be larger than the usual 1 MB (issue lists and bodies): up to maxBytes, and an
     * answer over that gives 502 SCM_FORGE_RESPONSE_TOO_LARGE, so a caller can ask for less.
     */
    public ForgeResponse get(String url, Map<String, String> headers, int maxBytes) {
        return exchange(HttpMethod.GET, url, headers, null, maxBytes, true);
    }

    private ForgeResponse exchange(HttpMethod method, String url, Map<String, String> headers, Object body,
                                   int maxBytes, boolean tooLargeCode) {
        URI uri = URI.create(url);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        long deadline = System.nanoTime() + timeout.toNanos();
        InetAddress address = address(uri, host, deadline);
        Map<String, String> sent = new LinkedHashMap<>(headers);
        sent.put("Accept", "application/json");
        byte[] content = null;
        if (body != null) {
            sent.put("Content-Type", "application/json");
            content = jsonMapper.writeValueAsBytes(body);
        }
        PinnedHttp.Response response;
        try {
            response = http.send(new InetSocketAddress(address, HostPattern.effectivePort(uri)),
                    new PinnedHttp.Request(method.name(), uri, sent, content), maxBytes,
                    Duration.ofNanos(Math.max(1, deadline - System.nanoTime())));
        } catch (RemoteFetchException exception) {
            if (tooLargeCode && exception.reason() == RemoteFetchException.Reason.TOO_LARGE) {
                throw new ApiRuntimeException(HttpStatus.BAD_GATEWAY, Code.SCM_FORGE_RESPONSE_TOO_LARGE,
                        "The forge answer is larger than this server reads");
            }
            log.warn("Forge API call failed: {}", exception.getClass().getSimpleName());
            throw unavailable();
        } catch (IOException | IllegalArgumentException exception) {
            log.warn("Forge API call failed: {}", exception.getClass().getSimpleName());
            throw unavailable();
        }
        int status = response.status();
        if (status < 200 || status > 299) {
            return new ForgeResponse(status, null, response.headers());
        }
        return new ForgeResponse(status, read(response.body()), response.headers());
    }

    /** The body of a 2xx answer, or the Kanop error for the forge status (its body is never relayed). */
    public JsonNode require(ForgeResponse response) {
        int status = response.status();
        if (status == 404) {
            throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.SCM_FORGE_REPOSITORY_NOT_FOUND,
                    "The forge does not know this repository or the credential cannot see it");
        }
        if (status == 401 || status == 403) {
            throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.SCM_FORGE_ACCESS_DENIED,
                    "The forge refused the API credential");
        }
        if (!response.ok()) {
            log.warn("Forge API call answered {}", status);
            throw unavailable();
        }
        return response.body();
    }

    private JsonNode read(byte[] bytes) {
        if (bytes.length == 0) {
            return null;
        }
        try {
            return jsonMapper.readTree(bytes);
        } catch (JacksonException exception) {
            throw unavailable();
        }
    }

    // An invalid entry stops the startup.
    private static List<HostPattern> patterns(List<String> entries) {
        return entries.stream().filter(entry -> !entry.isBlank()).map(HostPattern::parse).toList();
    }

    private InetAddress address(URI uri, String host, long deadline) {
        AddressGuard.Scope scope = internalHosts.stream().anyMatch(internal -> internal.matchesAddress(uri))
                ? AddressGuard.Scope.INTERNAL : AddressGuard.Scope.PUBLIC;
        try {
            return guard.resolve(host, scope, deadline);
        } catch (RemoteFetchException exception) {
            if (exception.getReason() == RemoteFetchException.Reason.NOT_PUBLIC) {
                throw notAllowed("The host " + host + " resolves to an address this server does not call"
                        + (scope == AddressGuard.Scope.PUBLIC ? " (list a host of your own network in kanop.scm.internal-hosts)" : ""));
            }
            log.warn("Forge API host lookup failed: {}", exception.getReason());
            throw unavailable();
        }
    }

    private static ApiRuntimeException unavailable() {
        return new ApiRuntimeException(HttpStatus.BAD_GATEWAY, Code.SCM_FORGE_UNAVAILABLE,
                "The forge could not be reached or gave an unexpected answer");
    }

    private static ApiRuntimeException notAllowed(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.SCM_BASE_URL_NOT_ALLOWED, message);
    }
}
