// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.micrometer.metrics.test.autoconfigure.AutoConfigureMetrics;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.tomcat.TomcatWebServer;
import org.springframework.boot.web.server.context.WebServerInitializedEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.boot.test.context.filter.annotation.TypeExcludeFilters;
import org.springframework.boot.test.web.server.LocalManagementPort;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The image with {@code KANOP_MANAGEMENT_PORT} set: the metrics on that port only, health on both. The default
 * mode (no management port) is covered by {@code health-api.feature}, which Cucumber runs on one port.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:kanopmanagement;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "kanop.public-url=https://kanop.example.test",
        "kanop.auth.token.allow-generated-key=true",
        "management.server.port=0"})
@ActiveProfiles("prod")
// Spring Boot tests turn every metrics export off unless asked.
@AutoConfigureMetrics
@TypeExcludeFilters(ProductionProfileTest.ApplicationBeansOnly.class)
@DirtiesContext
class ManagementPortTest {

    private static final String ADMIN = "metrics.admin";

    @DynamicPropertySource
    static void administrator(DynamicPropertyRegistry registry) {
        registry.add("kanop.admin.username", () -> ADMIN);
        registry.add("kanop.admin.email", () -> "metrics.admin@example.test");
        registry.add("kanop.admin.password", () -> UUID.randomUUID().toString());
    }

    @LocalServerPort
    private int port;

    @LocalManagementPort
    private int managementPort;

    @Autowired
    private ManagementServerAddress managementServer;

    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void theManagementPortServesTheMetricsWithoutAuthentication() throws Exception {
        assertThat(get(port, "/api/v1/auth/config").statusCode()).isEqualTo(200);
        get(port, "/api/v1/branding/assets/logo-dark");

        HttpResponse<String> metrics = get(managementPort, "/actuator/prometheus");

        assertThat(metrics.statusCode()).isEqualTo(200);
        assertThat(metrics.headers().firstValue("Content-Type")).hasValueSatisfying(type ->
                assertThat(type).startsWith("text/plain"));
        assertThat(metrics.body())
                .contains("jvm_memory_used_bytes{", "jvm_threads_live_threads", "process_uptime_seconds")
                .contains("hikaricp_connections_active{", "hikaricp_connections_max{")
                .contains("kanop_sse_connections 0")
                .contains("http_server_requests_seconds_count{", "uri=\"/api/v1/auth/config\"",
                        "uri=\"/api/v1/branding/assets/{kind}\"")
                .doesNotContain("logo-dark", ADMIN, "kanop.example.test");
    }

    @Test
    void theManagementServerListensOnLoopbackOnly() {
        assertThat(managementServer.address()).isEqualTo(InetAddress.getLoopbackAddress());
    }

    @Test
    void theManagementPortServesHealthAndNothingElse() throws Exception {
        assertThat(get(managementPort, "/actuator/health").body()).contains("\"status\":\"UP\"");
        assertThat(get(managementPort, "/actuator/health/readiness").statusCode()).isEqualTo(200);
        for (String path : new String[] {"/actuator/metrics", "/actuator/env", "/actuator", "/",
                "/api/v1/auth/config"}) {
            assertThat(get(managementPort, path).statusCode()).as(path).isEqualTo(404);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness"})
    void theMainPortKeepsTheHealthProbes(String path) throws Exception {
        HttpResponse<String> health = get(port, path);

        assertThat(health.statusCode()).isEqualTo(200);
        assertThat(health.body()).isEqualTo("{\"status\":\"UP\"}");
    }

    @Test
    void theMainPortServesNoMetrics() throws Exception {
        assertThat(get(port, "/actuator/prometheus").statusCode()).isEqualTo(404);
        assertThat(get(port, "/actuator/health/unknown").statusCode()).isEqualTo(404);
        assertThat(get(port, "/actuator/metrics").statusCode()).isEqualTo(401);
    }

    // The address the management server's connector was bound to, as the started server reports it.
    @TestConfiguration
    static class ManagementServerAddress implements ApplicationListener<WebServerInitializedEvent> {

        private volatile InetAddress address;

        @Override
        public void onApplicationEvent(WebServerInitializedEvent event) {
            if ("management".equals(event.getApplicationContext().getServerNamespace())
                    && event.getWebServer() instanceof TomcatWebServer tomcat) {
                address = (InetAddress) tomcat.getTomcat().getService().findConnectors()[0].getProperty("address");
            }
        }

        InetAddress address() {
            return address;
        }
    }

    private HttpResponse<String> get(int target, String path) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + target + path)).GET().build(),
                BodyHandlers.ofString());
    }
}
