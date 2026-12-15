// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.common.net.PinnedHttp.Request;
import org.tbounsiar.kanop.common.net.PinnedHttp.Response;
import org.tbounsiar.kanop.common.net.RemoteFetchException.Reason;
import org.tbounsiar.kanop.support.DripServer;

class PinnedHttpTest {

    private static final Duration DEADLINE = Duration.ofMillis(600);
    private static final Duration MARGIN = Duration.ofMillis(1500);

    private static final PinnedHttp HTTP = new PinnedHttp();
    private static HttpServer server;

    @BeforeAll
    static void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/fixed", exchange -> {
            byte[] body = "fixed body".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("X-Answer", "42");
            exchange.sendResponseHeaders(200, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
        });
        server.createContext("/chunked", exchange -> {
            exchange.sendResponseHeaders(200, 0);
            try (OutputStream out = exchange.getResponseBody()) {
                for (int i = 0; i < 3; i++) {
                    out.write(("part" + i + ";").getBytes(StandardCharsets.UTF_8));
                    out.flush();
                }
            }
        });
        server.createContext("/echo", exchange -> {
            byte[] received = exchange.getRequestBody().readAllBytes();
            String text = exchange.getRequestMethod() + " " + exchange.getRequestURI() + " host="
                    + exchange.getRequestHeaders().getFirst("Host") + " token="
                    + exchange.getRequestHeaders().getFirst("X-Token") + " body=" + new String(received, StandardCharsets.UTF_8);
            byte[] body = text.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(201, body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
        });
        server.createContext("/big", exchange -> {
            exchange.sendResponseHeaders(200, 0);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(new byte[10_000]);
            }
        });
        server.start();
    }

    @AfterAll
    static void stopServer() {
        server.stop(0);
        HTTP.destroy();
    }

    @Test
    void aTlsHandshakeDrippedByTheServerIsStoppedAtTheDeadline() throws IOException {
        try (DripServer drip = DripServer.start(DripServer.TLS_RECORD_HEADER)) {
            long start = System.nanoTime();
            assertThatThrownBy(() -> HTTP.send(drip.address(), get("https://pictures.example.test/carol.png"),
                    1024, DEADLINE)).isInstanceOf(SocketTimeoutException.class);
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(DEADLINE.plus(MARGIN));
        }
    }

    @Test
    void headersDrippedByTheServerAreStoppedAtTheDeadline() throws IOException {
        try (DripServer drip = DripServer.start("HTTP/1.1 200 OK\r\nX-Slow: ".getBytes(StandardCharsets.US_ASCII))) {
            long start = System.nanoTime();
            assertThatThrownBy(() -> HTTP.send(drip.address(), get("http://slow.example.test/"), 1024, DEADLINE))
                    .isInstanceOf(SocketTimeoutException.class);
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(DEADLINE.plus(MARGIN));
        }
    }

    @Test
    void aBodyDrippedByTheServerIsStoppedAtTheDeadline() throws IOException {
        try (DripServer drip = DripServer.start(DripServer.HTTP_HEADERS)) {
            long start = System.nanoTime();
            assertThatThrownBy(() -> HTTP.send(drip.address(), get("http://slow.example.test/"), 1024, DEADLINE))
                    .isInstanceOf(SocketTimeoutException.class);
            assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(DEADLINE.plus(MARGIN));
        }
    }

    @Test
    void readsABodyOfAnnouncedLengthWithTheResponseHeaders() throws Exception {
        Response response = HTTP.send(local(), get("http://forge.example.test/fixed"), 1024, Duration.ofSeconds(5));

        assertThat(response.status()).isEqualTo(200);
        assertThat(response.headers()).containsEntry("x-answer", "42");
        assertThat(new String(response.body(), StandardCharsets.UTF_8)).isEqualTo("fixed body");
    }

    @Test
    void readsAChunkedBody() throws Exception {
        Response response = HTTP.send(local(), get("http://forge.example.test/chunked"), 1024, Duration.ofSeconds(5));

        assertThat(new String(response.body(), StandardCharsets.UTF_8)).isEqualTo("part0;part1;part2;");
    }

    @Test
    void sendsTheMethodBodyAndHeadersToThePinnedAddressUnderTheHostName() throws Exception {
        Request request = new Request("POST", URI.create("http://forge.example.test:8089/echo?x=1"),
                Map.of("X-Token", "t-1"), "hello".getBytes(StandardCharsets.UTF_8));

        Response response = HTTP.send(local(), request, 1024, Duration.ofSeconds(5));

        assertThat(response.status()).isEqualTo(201);
        assertThat(new String(response.body(), StandardCharsets.UTF_8))
                .isEqualTo("POST /echo?x=1 host=forge.example.test:8089 token=t-1 body=hello");
    }

    @Test
    void aHeadAnswerHasNoBody() throws Exception {
        Request request = new Request("HEAD", URI.create("http://forge.example.test/fixed"), Map.of(), null);

        Response response = HTTP.send(local(), request, 1024, Duration.ofSeconds(5));

        assertThat(response.status()).isEqualTo(200);
        assertThat(response.body()).isEmpty();
    }

    @Test
    void aBodyOverTheLimitIsRefused() {
        assertThatThrownBy(() -> HTTP.send(local(), get("http://forge.example.test/big"), 1000, Duration.ofSeconds(5)))
                .isInstanceOfSatisfying(RemoteFetchException.class,
                        exception -> assertThat(exception.getReason()).isEqualTo(Reason.TOO_LARGE));
        assertThatThrownBy(() -> HTTP.send(local(), get("http://forge.example.test/fixed"), 5, Duration.ofSeconds(5)))
                .isInstanceOfSatisfying(RemoteFetchException.class,
                        exception -> assertThat(exception.getReason()).isEqualTo(Reason.TOO_LARGE));
    }

    @Test
    void headersThatWouldChangeTheFramingOrSplitTheRequestAreRefused() {
        for (Map<String, String> headers : java.util.List.of(Map.of("Host", "other.example.test"),
                Map.of("Content-Length", "1"), Map.of("Transfer-Encoding", "chunked"), Map.of("Connection", "keep-alive"),
                Map.of("X-Token", "a\r\nX-Injected: 1"), Map.of("Bad Name", "x"))) {
            Request request = new Request("GET", URI.create("http://forge.example.test/fixed"), headers, null);
            assertThatThrownBy(() -> HTTP.send(local(), request, 1024, Duration.ofSeconds(5)))
                    .isInstanceOf(IllegalArgumentException.class);
        }
    }

    private static Request get(String url) {
        return new Request("GET", URI.create(url), Map.of(), null);
    }

    private static InetSocketAddress local() {
        return server.getAddress();
    }
}
