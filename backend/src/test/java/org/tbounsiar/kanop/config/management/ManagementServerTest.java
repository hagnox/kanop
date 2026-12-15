// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.management;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.env.MockEnvironment;

class ManagementServerTest {

    @Test
    void noManagementPortIsTheDefault() {
        assertThatCode(() -> ManagementServer.requireSeparatePort(new MockEnvironment())).doesNotThrowAnyException();
        assertThatCode(() -> ManagementServer.requireSeparatePort(new MockEnvironment()
                .withProperty("management.server.port", ""))).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource({"9090, 8080", "9090, ''", "0, 0"})
    void aSeparatePortIsAccepted(String management, String server) {
        MockEnvironment environment = new MockEnvironment().withProperty("management.server.port", management);
        if (!server.isEmpty()) {
            environment.setProperty("server.port", server);
        }
        assertThatCode(() -> ManagementServer.requireSeparatePort(environment)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource({"8080, 8080", "8080, ''", "-1, 8080"})
    void theServerPortOrNoPortAtAllIsRefused(String management, String server) {
        MockEnvironment environment = new MockEnvironment().withProperty("management.server.port", management);
        if (!server.isEmpty()) {
            environment.setProperty("server.port", server);
        }
        assertThatThrownBy(() -> ManagementServer.requireSeparatePort(environment))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("KANOP_MANAGEMENT_PORT (management.server.port=" + management + ")");
    }
}
