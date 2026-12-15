// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.management;

import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.actuate.autoconfigure.web.server.ConditionalOnManagementPort;
import org.springframework.boot.actuate.autoconfigure.web.server.ManagementPortType;
import org.springframework.boot.actuate.endpoint.ApiVersion;
import org.springframework.boot.actuate.endpoint.SecurityContext;
import org.springframework.boot.actuate.endpoint.web.WebEndpointResponse;
import org.springframework.boot.actuate.endpoint.web.WebServerNamespace;
import org.springframework.boot.health.actuate.endpoint.HealthDescriptor;
import org.springframework.boot.health.actuate.endpoint.HealthEndpointWebExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

/**
 * With a separate management port, Spring Boot moves the whole actuator there. The image health check, the
 * compose files and the probes documented for the main port keep working: the same health and groups, status
 * only, from the actuator's own health endpoint.
 */
@RestController
@RequiredArgsConstructor
@ConditionalOnManagementPort(ManagementPortType.DIFFERENT)
public class MainServerHealthController {

    private final HealthEndpointWebExtension health;

    @AccessLevel(TokenLevel.READ)
    @GetMapping(ManagementServer.HEALTH)
    public ResponseEntity<Map<String, String>> health() {
        return answer(health.health(ApiVersion.LATEST, WebServerNamespace.SERVER, SecurityContext.NONE, false));
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping(ManagementServer.HEALTH + "/{group}")
    public ResponseEntity<Map<String, String>> group(@PathVariable String group) {
        return answer(health.health(ApiVersion.LATEST, WebServerNamespace.SERVER, SecurityContext.NONE, false,
                group));
    }

    private static ResponseEntity<Map<String, String>> answer(WebEndpointResponse<HealthDescriptor> response) {
        HealthDescriptor descriptor = response.getBody();
        if (descriptor == null) {
            return ResponseEntity.status(response.getStatus()).build();
        }
        return ResponseEntity.status(response.getStatus()).body(Map.of("status", descriptor.getStatus().getCode()));
    }
}
