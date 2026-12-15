// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.util.Locale;
import java.util.Set;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Real HTTP listener for the live forge scenarios: the test application runs on MockMvc, so the
 * forge (a container reaching the host through host.docker.internal) posts here and the request is
 * replayed through the full filter chain. It listens on all interfaces because a loopback listener
 * is unreachable from the container, and forwards only webhook deliveries; it lives for one
 * scenario.
 */
public class WebhookRelay implements AutoCloseable {

    private static final String WEBHOOK_PREFIX = "/api/v1/scm/webhooks/";
    private static final int MAX_BODY_BYTES = 2 * 1_048_576;
    private static final Set<String> SKIPPED_HEADERS = Set.of("host", "content-length", "transfer-encoding",
            "connection");

    private final HttpServer server;
    private final MockMvc mockMvc;

    public WebhookRelay(MockMvc mockMvc) throws IOException {
        this.mockMvc = mockMvc;
        this.server = HttpServer.create(new InetSocketAddress("0.0.0.0", 0), 0);
        server.createContext("/", this::handle);
        server.start();
    }

    public int port() {
        return server.getAddress().getPort();
    }

    private void handle(HttpExchange exchange) throws IOException {
        try (exchange) {
            String path = exchange.getRequestURI().getRawPath();
            if (!"POST".equals(exchange.getRequestMethod()) || !path.startsWith(WEBHOOK_PREFIX)
                    || !path.substring(WEBHOOK_PREFIX.length()).matches("[0-9]{1,18}")) {
                respond(exchange, 404, new byte[0]);
                return;
            }
            MockHttpServletResponse response;
            try {
                response = forward(exchange, path);
            } catch (Exception exception) {
                respond(exchange, 500, new byte[0]);
                return;
            }
            respond(exchange, response.getStatus(), response.getContentAsByteArray());
        }
    }

    private MockHttpServletResponse forward(HttpExchange exchange, String path) throws Exception {
        byte[] body;
        try (InputStream input = exchange.getRequestBody()) {
            body = input.readNBytes(MAX_BODY_BYTES);
        }
        MockHttpServletRequestBuilder request = post(path).contentType(MediaType.APPLICATION_JSON).content(body);
        exchange.getRequestHeaders().forEach((name, values) -> {
            if (!SKIPPED_HEADERS.contains(name.toLowerCase(Locale.ROOT))) {
                values.forEach(value -> request.header(name, value));
            }
        });
        return mockMvc.perform(request).andReturn().getResponse();
    }

    private static void respond(HttpExchange exchange, int status, byte[] body) throws IOException {
        exchange.sendResponseHeaders(status, body.length == 0 ? -1 : body.length);
        if (body.length > 0) {
            try (OutputStream output = exchange.getResponseBody()) {
                output.write(body);
            }
        }
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
