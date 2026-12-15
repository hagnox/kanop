// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.service.ProgrammaticAccess;

/**
 * The configuration lock as an operator sets it: the property itself and the environment variable of the shipped
 * configuration, applied when Kanop has started.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:kanopaccesslock;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "kanop.programmatic-access.force-personal-tokens-off=true",
        "KANOP_FORCE_MCP_OFF=true"})
@ActiveProfiles("test")
@DirtiesContext
class ProgrammaticAccessConfigurationTest {

    @Autowired
    private ProgrammaticAccessProperties properties;

    @Autowired
    private ProgrammaticAccess access;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void thePropertyAndTheEnvironmentVariableForceTheSwitchesOff() {
        assertThat(properties.forcePersonalTokensOff()).isTrue();
        assertThat(properties.forceMcpOff()).isTrue();
        assertThat(access.forcedOff(ProgrammaticAccessSwitch.PERSONAL_TOKENS)).isTrue();
        assertThat(access.forcedOff(ProgrammaticAccessSwitch.MCP)).isTrue();
    }

    @Test
    void theLockIsRecordedOnceKanopHasStarted() {
        jdbc.update("update programmatic_access_settings set personal_tokens_enabled = true, mcp_enabled = true");

        Map<String, Object> row = jdbc.queryForMap(
                "select personal_tokens_forced_off, mcp_forced_off from programmatic_access_settings");

        assertThat(row).containsEntry("personal_tokens_forced_off", true).containsEntry("mcp_forced_off", true);
        assertThat(access.isOn(ProgrammaticAccessSwitch.PERSONAL_TOKENS)).isFalse();
        assertThat(access.isOn(ProgrammaticAccessSwitch.MCP)).isFalse();
    }
}
