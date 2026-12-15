// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import com.sun.net.httpserver.HttpServer;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Component;

/**
 * Local HTTP server standing in for the GitHub and GitLab APIs: canned answers by method and raw
 * request path (an answer registered with "?query" matches only that query, before the path-only one),
 * with optional response headers, the headers of the last request (to check the credential was sent)
 * and every request received. Not found → 404. Queued answers (a model provider's turns) go out once each, in order,
 * before the canned one.
 */
@Component
public class ForgeStub {

    private record Answer(int status, String body, Map<String, String> headers, long delayMillis) {
    }

    public record Received(String method, String rawPath, String rawQuery, String body) {
    }

    private final HttpServer server;
    private final Map<String, Answer> answers = new ConcurrentHashMap<>();
    private final Map<String, Queue<Answer>> queued = new ConcurrentHashMap<>();
    private final Map<String, String> lastHeaders = new ConcurrentHashMap<>();
    private final List<Received> received = new CopyOnWriteArrayList<>();

    public ForgeStub() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            lastHeaders.clear();
            exchange.getRequestHeaders().forEach((name, values) -> lastHeaders.put(name.toLowerCase(), values.getFirst()));
            String method = exchange.getRequestMethod();
            String path = exchange.getRequestURI().getRawPath();
            String query = exchange.getRequestURI().getRawQuery();
            received.add(new Received(method, path, query,
                    new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
            Queue<Answer> turns = queued.get(key(method, path));
            Answer answer = turns == null ? null : turns.poll();
            if (answer == null && query != null) {
                answer = answers.get(key(method, path + "?" + query));
            }
            if (answer == null) {
                answer = answers.getOrDefault(key(method, path), new Answer(404, "{}", Map.of(), 0));
            }
            if (answer.delayMillis() > 0) {
                try {
                    Thread.sleep(answer.delayMillis());
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                }
            }
            byte[] body = answer.body().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            answer.headers().forEach((name, value) -> exchange.getResponseHeaders().set(name, value));
            exchange.sendResponseHeaders(answer.status(), body.length);
            try (OutputStream output = exchange.getResponseBody()) {
                output.write(body);
            }
        });
        server.start();
    }

    public String baseUrl() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    public void answer(String method, String rawPath, int status, String body) {
        answer(method, rawPath, status, body, Map.of());
    }

    public void answer(String method, String rawPath, int status, String body, Map<String, String> headers) {
        answer(method, rawPath, status, body, headers, 0);
    }

    /** An answer sent only after a delay, for calls that must still be running when the test acts. */
    public void answer(String method, String rawPath, int status, String body, Map<String, String> headers,
                       long delayMillis) {
        answers.put(key(method, rawPath), new Answer(status, body, headers, delayMillis));
    }

    /** An answer sent once, after the ones queued before it. */
    public void queue(String method, String rawPath, int status, String body) {
        queued.computeIfAbsent(key(method, rawPath), key -> new ConcurrentLinkedQueue<>())
                .add(new Answer(status, body, Map.of(), 0));
    }

    public String lastHeader(String name) {
        return lastHeaders.get(name.toLowerCase());
    }

    public List<Received> received() {
        return List.copyOf(received);
    }

    /** Requests to this path; a path given with "?query" also needs that exact query. */
    public List<Received> received(String method, String rawPath) {
        return received.stream().filter(request -> request.method().equals(method) && (rawPath.contains("?")
                ? rawPath.equals(request.rawPath() + "?" + request.rawQuery()) : request.rawPath().equals(rawPath)))
                .toList();
    }

    public void reset() {
        answers.clear();
        queued.clear();
        lastHeaders.clear();
        received.clear();
    }

    private static String key(String method, String rawPath) {
        return method + " " + rawPath;
    }

    @PreDestroy
    public void stop() {
        server.stop(0);
    }
}
