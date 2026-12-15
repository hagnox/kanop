// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import javax.net.ssl.SSLException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto.Outcome;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.common.net.AddressGuard;
import org.tbounsiar.kanop.common.net.HostPattern;
import org.tbounsiar.kanop.common.net.PinnedHttp;
import org.tbounsiar.kanop.common.net.PublicAddresses;
import org.tbounsiar.kanop.common.net.RemoteFetchException;
import org.tbounsiar.kanop.config.AssistantProperties;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Calls to the model provider. The base URL is chosen by an administrator, so a provider on the operator's own
 * network is allowed (Ollama, a local OpenAI-compatible server), but never a link-local, multicast or reserved
 * address; the address is checked once and pinned for the call, redirects are not followed, one deadline covers
 * the whole exchange and the answer is bounded. Plain http is refused towards a public address, so the API key
 * never crosses the internet in clear.
 */
@Slf4j
@Component
public class AssistantProviderClient {

    static final String ANTHROPIC_VERSION = "2023-06-01";
    private static final int MAX_RESPONSE_BYTES = 1_048_576;
    private static final Pattern PROVIDER_CODE = Pattern.compile("[A-Za-z0-9_.-]{1,64}");

    private final AddressGuard guard;
    private final PinnedHttp http;
    private final JsonMapper jsonMapper;
    private final Duration timeout;
    private final Duration chatTimeout;

    public AssistantProviderClient(AddressGuard guard, PinnedHttp http, JsonMapper jsonMapper,
                                   AssistantProperties properties) {
        this.guard = guard;
        this.http = http;
        this.jsonMapper = jsonMapper;
        this.timeout = properties.httpTimeout();
        this.chatTimeout = properties.chatTimeout();
    }

    /**
     * Canonical form of a base URL (lower-case scheme and host, port unless the scheme's default, path without
     * trailing slash), or 400 ASSISTANT_BASE_URL_NOT_ALLOWED.
     */
    public static String normalizeBaseUrl(String baseUrl) {
        URI uri;
        try {
            uri = new URI(baseUrl.strip());
        } catch (URISyntaxException exception) {
            throw notAllowed("The base URL is not a valid URL");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http")) {
            throw notAllowed("The base URL must use https or http");
        }
        if (uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawQuery() != null
                || uri.getRawFragment() != null) {
            throw notAllowed("The base URL must be scheme://host[:port][/path]");
        }
        String path = uri.getRawPath() == null ? "" : uri.getRawPath().replaceAll("/+$", "");
        return origin(scheme, uri.getHost().toLowerCase(Locale.ROOT), HostPattern.effectivePort(uri)) + path;
    }

    /** scheme://host[:port] of a normalized base URL: what the administrator's consent is given for. */
    public static String origin(String baseUrl) {
        URI uri = URI.create(baseUrl);
        return origin(uri.getScheme(), uri.getHost(), HostPattern.effectivePort(uri));
    }

    /** The host of a normalized base URL, as named in the audit trail. */
    public static String host(String baseUrl) {
        return baseUrl == null ? null : URI.create(baseUrl).getHost();
    }

    private static String origin(String scheme, String host, int port) {
        boolean defaultPort = port == (scheme.equals("http") ? 80 : 443);
        return scheme + "://" + host + (defaultPort ? "" : ":" + port);
    }

    /**
     * Checks that the provider answers with this key and knows the model. The answer is classified, never relayed:
     * a provider address on the operator's network must not turn the test into a way to read internal services.
     */
    public AssistantConnectionResultDto testConnection(AssistantProvider provider, String baseUrl, String model,
                                                       String apiKey) {
        Map<String, String> headers = new LinkedHashMap<>();
        Exchange exchange;
        try {
            exchange = switch (provider) {
                case OPENAI_COMPATIBLE -> {
                    bearer(headers, apiKey);
                    yield exchange("GET", baseUrl + "/models", headers, null, timeout);
                }
                case ANTHROPIC -> {
                    anthropic(headers, apiKey);
                    yield exchange("GET", baseUrl + "/v1/models/" + URLEncoder.encode(model, StandardCharsets.UTF_8)
                            .replace("+", "%20"), headers, null, timeout);
                }
                case OLLAMA -> {
                    bearer(headers, apiKey);
                    yield exchange("POST", baseUrl + "/api/show", headers,
                            jsonMapper.writeValueAsBytes(Map.of("model", model)), timeout);
                }
            };
        } catch (AssistantProviderException exception) {
            return AssistantConnectionResultDto.failed(exception.outcome(), null, null);
        }
        int status = exchange.response().status();
        JsonNode body = read(exchange.response().body());
        if (status < 200 || status > 299) {
            log.warn("Assistant provider answered {}", status);
            return AssistantConnectionResultDto.failed(outcome(status), status,
                    exchange.publicAddress() ? providerCode(body) : null);
        }
        if (provider == AssistantProvider.OPENAI_COMPATIBLE && !lists(body, model)) {
            return AssistantConnectionResultDto.failed(
                    body == null ? Outcome.INVALID_ANSWER : Outcome.MODEL_NOT_OFFERED, status, null);
        }
        return AssistantConnectionResultDto.succeeded(status);
    }

    /** The provider's model behind Spring AI's ChatModel, for one conversation step. */
    public AssistantChatModel chatModel(AssistantProvider provider, String baseUrl, String model, String apiKey) {
        return new AssistantChatModel(this, jsonMapper, provider, baseUrl, model, apiKey);
    }

    /**
     * One chat call (POST, JSON body) with the chat deadline; the answer is returned only for a 2xx status. A failed
     * call names its outcome, the status and, for a provider on a public address, the provider's error code: never
     * the answer's text, which may echo the key or an internal page.
     */
    JsonNode chat(String url, Map<String, String> headers, byte[] body) {
        Exchange exchange = exchange("POST", url, headers, body, chatTimeout);
        int status = exchange.response().status();
        JsonNode answer = read(exchange.response().body());
        if (status < 200 || status > 299) {
            log.warn("Assistant provider answered {}", status);
            throw new AssistantProviderException(outcome(status), status,
                    exchange.publicAddress() ? providerCode(answer) : null);
        }
        if (answer == null || !answer.isObject()) {
            throw new AssistantProviderException(Outcome.INVALID_ANSWER, status, null);
        }
        return answer;
    }

    static void bearer(Map<String, String> headers, String apiKey) {
        if (apiKey != null) {
            headers.put("Authorization", "Bearer " + apiKey);
        }
    }

    static void anthropic(Map<String, String> headers, String apiKey) {
        headers.put("x-api-key", apiKey);
        headers.put("anthropic-version", ANTHROPIC_VERSION);
    }

    private record Exchange(PinnedHttp.Response response, boolean publicAddress) {
    }

    private Exchange exchange(String method, String url, Map<String, String> headers, byte[] body, Duration limit) {
        try {
            return send(method, url, headers, body, limit);
        } catch (RemoteFetchException exception) {
            log.warn("Assistant provider call failed: {}", exception.reason());
            throw new AssistantProviderException(outcome(exception.reason()), null, null);
        } catch (SSLException exception) {
            log.warn("Assistant provider call failed: {}", exception.getClass().getSimpleName());
            throw new AssistantProviderException(Outcome.TLS_FAILED, null, null);
        } catch (SocketTimeoutException exception) {
            log.warn("Assistant provider call failed: {}", exception.getClass().getSimpleName());
            throw new AssistantProviderException(Outcome.TIMEOUT, null, null);
        } catch (IOException | IllegalArgumentException exception) {
            log.warn("Assistant provider call failed: {}", exception.getClass().getSimpleName());
            throw new AssistantProviderException(Outcome.UNREACHABLE, null, null);
        }
    }

    private Exchange send(String method, String url, Map<String, String> headers, byte[] body, Duration limit)
            throws IOException, RemoteFetchException {
        URI uri = URI.create(url);
        long deadline = System.nanoTime() + limit.toNanos();
        InetAddress address = guard.resolve(uri.getHost(), AddressGuard.Scope.INTERNAL, deadline);
        boolean publicAddress = PublicAddresses.isPublic(address);
        if ("http".equals(uri.getScheme()) && publicAddress) {
            throw notAllowed("Plain http is accepted only for a provider on your own network: use https");
        }
        Map<String, String> sent = new LinkedHashMap<>(headers);
        sent.put("Accept", "application/json");
        if (body != null) {
            sent.put("Content-Type", "application/json");
        }
        PinnedHttp.Response response = http.send(new InetSocketAddress(address, HostPattern.effectivePort(uri)),
                new PinnedHttp.Request(method, uri, sent, body), MAX_RESPONSE_BYTES,
                Duration.ofNanos(Math.max(1, deadline - System.nanoTime())));
        return new Exchange(response, publicAddress);
    }

    private JsonNode read(byte[] bytes) {
        if (bytes.length == 0) {
            return null;
        }
        try {
            return jsonMapper.readTree(bytes);
        } catch (JacksonException exception) {
            return null;
        }
    }

    private static boolean lists(JsonNode body, String model) {
        JsonNode data = body == null ? null : body.get("data");
        if (data == null || !data.isArray()) {
            return false;
        }
        for (JsonNode entry : data) {
            JsonNode id = entry.get("id");
            if (id != null && model.equals(id.asString())) {
                return true;
            }
        }
        return false;
    }

    // OpenAI: {"error": {"code": "invalid_api_key", ...}}; Anthropic: {"error": {"type": "authentication_error"}}.
    // Only a short identifier passes; free text (which may echo the key or an internal page) never does.
    static String providerCode(JsonNode body) {
        JsonNode error = body == null ? null : body.get("error");
        if (error == null || !error.isObject()) {
            return null;
        }
        for (String field : List.of("code", "type")) {
            JsonNode value = error.get(field);
            if (value != null && value.isString() && PROVIDER_CODE.matcher(value.asString()).matches()) {
                return value.asString();
            }
        }
        return null;
    }

    static Outcome outcome(int status) {
        if (status >= 300 && status <= 399) {
            return Outcome.REDIRECTED;
        }
        if (status == 401 || status == 403) {
            return Outcome.AUTH_REFUSED;
        }
        if (status == 404) {
            return Outcome.NOT_FOUND;
        }
        return status >= 500 ? Outcome.SERVER_ERROR : Outcome.CLIENT_ERROR;
    }

    private static Outcome outcome(RemoteFetchException.Reason reason) {
        return switch (reason) {
            case TIMEOUT -> Outcome.TIMEOUT;
            case TOO_LARGE -> Outcome.INVALID_ANSWER;
            default -> Outcome.UNREACHABLE;
        };
    }

    private static ApiRuntimeException notAllowed(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.ASSISTANT_BASE_URL_NOT_ALLOWED, message);
    }
}
