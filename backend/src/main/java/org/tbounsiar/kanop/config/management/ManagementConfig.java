// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.management;

import org.springframework.boot.actuate.endpoint.EndpointFilter;
import org.springframework.boot.actuate.endpoint.EndpointId;
import org.springframework.boot.actuate.endpoint.web.ExposableWebEndpoint;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods = false)
public class ManagementConfig {

    private static final EndpointId PROMETHEUS = EndpointId.of("prometheus");

    // The exposure lists prometheus for the management server; without a separate port it would land on the
    // public one, so it is not mapped at all. Whatever the exposure settings say.
    @Bean
    EndpointFilter<ExposableWebEndpoint> metricsOnManagementServerOnly(Environment environment) {
        boolean separate = ManagementServer.separate(environment);
        return endpoint -> separate || !PROMETHEUS.equals(endpoint.getEndpointId());
    }
}
