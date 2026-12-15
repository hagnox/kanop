// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.service.ProgrammaticAccess;
import org.tbounsiar.kanop.config.ProgrammaticAccessProperties;

@RequiredArgsConstructor
public class ProgrammaticAccessSteps {

    private final JdbcTemplate jdbc;
    private final ProgrammaticAccess access;
    private final ProgrammaticAccessProperties shippedConfiguration;
    private final ScimSteps scimSteps;

    private boolean configurationChanged;

    @After
    public void restoreConfiguration() {
        if (configurationChanged) {
            access.applyConfiguration(shippedConfiguration);
            configurationChanged = false;
        }
    }

    @Given("the user {string} holds a personal access token with the scopes {string}")
    public void holdsToken(String username, String scopes) throws Exception {
        scimSteps.holdsToken(username, scopes);
    }

    @Given("personal access tokens are turned off")
    public void personalTokensOff() {
        jdbc.update("update programmatic_access_settings set personal_tokens_enabled = false");
    }

    @Given("the MCP server is turned off")
    public void mcpOff() {
        jdbc.update("update programmatic_access_settings set mcp_enabled = false");
    }

    @Given("Kanop has no programmatic access settings")
    public void noSettings() {
        jdbc.update("delete from programmatic_access_settings");
    }

    // What Kanop does at startup with the configuration it was given.
    @Given("Kanop starts with the configuration forcing off {string}")
    public void startsForcingOff(String switches) {
        configurationChanged = true;
        access.applyConfiguration(new ProgrammaticAccessProperties(
                switches.contains("personal tokens"), switches.contains("MCP")));
    }

    @Given("Kanop starts without forcing any access off")
    public void startsWithoutLock() {
        configurationChanged = true;
        access.applyConfiguration(new ProgrammaticAccessProperties(false, false));
    }
}
