// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Forge API calls made by the live scenarios on behalf of a developer (commits, merge or pull requests)
 * and of a maintainer (webhooks, branch cleanup): GitLab API v4 with PRIVATE-TOKEN, Forgejo API v1 with
 * "Authorization: token". The token never appears in messages; failures report the method, path and status only.
 */
public class LiveForge {

    public record Answer(int status, JsonNode body) {

        public boolean ok() {
            return status >= 200 && status <= 299;
        }
    }

    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final String name;
    private final String baseUrl;
    private final String apiPath;
    private final String authHeader;
    private final String authValue;
    private final JsonMapper jsonMapper;

    private LiveForge(String name, String baseUrl, String apiPath, String authHeader, String authValue,
                      JsonMapper jsonMapper) {
        this.name = name;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.apiPath = apiPath;
        this.authHeader = authHeader;
        this.authValue = authValue;
        this.jsonMapper = jsonMapper;
    }

    public static LiveForge gitLab(String baseUrl, String token, JsonMapper jsonMapper) {
        return new LiveForge("GitLab", baseUrl, "/api/v4", "PRIVATE-TOKEN", token, jsonMapper);
    }

    public static LiveForge forgejo(String baseUrl, String token, JsonMapper jsonMapper) {
        return new LiveForge("Forgejo", baseUrl, "/api/v1", "Authorization", "token " + token, jsonMapper);
    }

    public String baseUrl() {
        return baseUrl;
    }

    public static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    /** Path relative to the API root, e.g. "/projects/kanop-test%2Fbackend" (GitLab), "/repos/kanop-test/backend". */
    public Answer call(String method, String path, Map<String, ?> body) {
        HttpRequest.BodyPublisher publisher = body == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofByteArray(jsonMapper.writeValueAsBytes(body));
        HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + apiPath + path))
                .timeout(Duration.ofSeconds(30))
                .header(authHeader, authValue)
                .header("Content-Type", "application/json")
                .method(method, publisher)
                .build();
        try {
            HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            return new Answer(response.statusCode(), json(response.body()));
        } catch (IOException exception) {
            throw new IllegalStateException(method + " " + path + " failed: " + exception.getClass().getSimpleName());
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(method + " " + path + " interrupted");
        }
    }

    private JsonNode json(byte[] bytes) {
        try {
            return bytes.length == 0 ? null : jsonMapper.readTree(bytes);
        } catch (JacksonException exception) {
            return null;
        }
    }

    public JsonNode require(String method, String path, Map<String, ?> body) {
        Answer answer = call(method, path, body);
        if (!answer.ok()) {
            throw new AssertionError(name + " " + method + " " + path + " answered " + answer.status());
        }
        return answer.body();
    }
}
