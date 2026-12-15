// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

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
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.filter.annotation.TypeExcludeFilters;
import org.springframework.boot.test.web.server.LocalManagementPort;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * A base path and a management port together: the health probes stay on the main port under the base path (what
 * the image health check reads), while the management server keeps its own root, without the base path.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:kanopbasemanagement;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "kanop.base-path=/kanop",
        "kanop.public-url=https://kanop.example.test/kanop",
        "kanop.auth.token.allow-generated-key=true",
        "management.server.port=0"})
@ActiveProfiles("prod")
@AutoConfigureMetrics
@TypeExcludeFilters(ProductionProfileTest.ApplicationBeansOnly.class)
@DirtiesContext
class BasePathManagementTest {

    @DynamicPropertySource
    static void administrator(DynamicPropertyRegistry registry) {
        registry.add("kanop.admin.username", () -> "base.metrics.admin");
        registry.add("kanop.admin.email", () -> "base.metrics.admin@example.test");
        registry.add("kanop.admin.password", () -> UUID.randomUUID().toString());
    }

    @LocalServerPort
    private int port;

    @LocalManagementPort
    private int managementPort;

    private final HttpClient http = HttpClient.newHttpClient();

    @ParameterizedTest
    @ValueSource(strings = {"/kanop/actuator/health", "/kanop/actuator/health/liveness",
            "/kanop/actuator/health/readiness"})
    void theMainPortKeepsTheHealthProbesUnderTheBasePath(String path) throws Exception {
        HttpResponse<String> health = get(port, path);

        assertThat(health.statusCode()).isEqualTo(200);
        assertThat(health.body()).isEqualTo("{\"status\":\"UP\"}");
    }

    @Test
    void theMainPortServesNothingOutsideTheBasePathAndNoMetrics() throws Exception {
        assertThat(get(port, "/actuator/health").statusCode()).isEqualTo(404);
        assertThat(get(port, "/kanop/actuator/prometheus").statusCode()).isEqualTo(404);
    }

    @Test
    void theManagementServerIgnoresTheBasePath() throws Exception {
        assertThat(get(managementPort, "/actuator/prometheus").statusCode()).isEqualTo(200);
        assertThat(get(managementPort, "/actuator/health").body()).contains("\"status\":\"UP\"");
        assertThat(get(managementPort, "/kanop/actuator/prometheus").statusCode()).isEqualTo(404);
        assertThat(get(managementPort, "/kanop/actuator/health").statusCode()).isEqualTo(404);
    }

    private HttpResponse<String> get(int target, String path) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + target + path)).GET().build(),
                BodyHandlers.ofString());
    }
}
