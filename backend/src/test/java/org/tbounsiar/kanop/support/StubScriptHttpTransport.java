// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InterruptedIOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.scripting.bridge.PinnedScriptHttpTransport;
import org.tbounsiar.kanop.scripting.bridge.ScriptHttpTransport;
import tools.jackson.databind.json.JsonMapper;

// Stands in for the remote systems scripts call. Every request is recorded. Requests to
// local.example.test go through the real transport to a local server with misbehaving endpoints
// (redirect, oversized body, cookie, slow drip); any other host gets an echo of its request
// headers, as a careless remote API would, unless a canned JSON answer was registered for its path.
// Requests under a held prefix wait until the scenario releases them (at most HOLD_LIMIT), to keep
// script runs busy.
@Primary
@Component
public class StubScriptHttpTransport implements ScriptHttpTransport, DisposableBean {

    static final String LOCAL_HOST = "local.example.test";
    private static final long HOLD_LIMIT_SECONDS = 15;

    private final List<Request> received = new CopyOnWriteArrayList<>();
    private final Map<String, String> canned = new ConcurrentHashMap<>();
    private final JsonMapper jsonMapper = JsonMapper.builder().build();
    private final List<String> held = new CopyOnWriteArrayList<>();
    private volatile CountDownLatch release = new CountDownLatch(1);
    private final PinnedScriptHttpTransport real;
    private HttpServer server;

    public StubScriptHttpTransport(PinnedScriptHttpTransport real) {
        this.real = real;
    }

    // The local server listens on a random port: the request keeps its name and checked address.
    @Override
    public Response send(Request request, int maxBytes) throws IOException {
        received.add(request);
        CountDownLatch latch = release;
        String target = request.uri().getHost() + request.uri().getPath();
        if (held.stream().anyMatch(target::startsWith)) {
            hold(latch);
        }
        if (LOCAL_HOST.equals(request.uri().getHost())) {
            URI local = URI.create("http://" + LOCAL_HOST + ":" + server().getAddress().getPort()
                    + request.uri().getRawPath());
            return real.send(new Request(request.method(), local, request.address(), request.headers(),
                    request.body(), request.timeout()), maxBytes);
        }
        String json = canned.get(request.uri().getHost() + request.uri().getPath());
        if (json != null) {
            return new Response(200, Map.of("content-type", "application/json"), json.getBytes(StandardCharsets.UTF_8));
        }
        byte[] body = jsonMapper.writeValueAsString(Map.of("path", request.uri().getPath(),
                "headers", request.headers())).getBytes(StandardCharsets.UTF_8);
        return new Response(201, Map.of("content-type", "application/json",
                "x-echo-authorization", request.headers().getOrDefault("Authorization", "")), body);
    }

    public List<Request> received() {
        return received;
    }

    public List<Request> receivedFor(String host) {
        return received.stream().filter(request -> host.equals(request.uri().getHost())).toList();
    }

    // host + path answers 200 with this JSON body instead of the echo.
    public void respond(String hostAndPath, String json) {
        canned.put(hostAndPath, json);
    }

    private static void hold(CountDownLatch latch) throws InterruptedIOException {
        try {
            latch.await(HOLD_LIMIT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new InterruptedIOException("held request interrupted");
        }
    }

    // Requests whose host + path start with prefix wait for release().
    public void hold(String prefix) {
        held.add(prefix);
    }

    public void release() {
        held.clear();
        CountDownLatch previous = release;
        release = new CountDownLatch(1);
        previous.countDown();
    }

    public void clear() {
        release();
        received.clear();
        canned.clear();
    }

    private synchronized HttpServer server() throws IOException {
        if (server == null) {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
            server.createContext("/redirect", exchange -> {
                exchange.getResponseHeaders().add("Location", "https://evil.example.test/stolen");
                reply(exchange, 302, "");
            });
            server.createContext("/big", exchange -> reply(exchange, 200, "x".repeat(100_000)));
            server.createContext("/cookie", exchange -> {
                exchange.getResponseHeaders().add("Set-Cookie", "session=remote-session; HttpOnly");
                exchange.getResponseHeaders().add("X-Ok", "yes");
                reply(exchange, 200, "ok");
            });
            server.createContext("/slow", exchange -> {
                exchange.sendResponseHeaders(200, 0);
                try (OutputStream output = exchange.getResponseBody()) {
                    for (int i = 0; i < 100; i++) {
                        output.write('x');
                        output.flush();
                        Thread.sleep(100);
                    }
                } catch (IOException | InterruptedException exception) {
                    // The client gave up: expected for this endpoint.
                }
            });
            server.start();
        }
        return server;
    }

    private static void reply(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length == 0 ? -1 : bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    @Override
    public void destroy() {
        if (server != null) {
            server.stop(0);
        }
    }
}
