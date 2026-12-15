// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.service.PublicLinks;

@RequiredArgsConstructor
public class NotesSteps {

    private final ApiSteps api;
    private final McpSteps mcp;
    private final JdbcTemplate jdbc;
    private final PublicLinks links;

    @Given("the story {string} has the type {word}")
    public void storyType(String name, String type) {
        assertThat(jdbc.update("update story set type = ? where name = ?", type, name)).isEqualTo(1);
    }

    /** {base} is the public URL of Kanop; {story:Name} and the other placeholders give ids. The text ends a line. */
    @Then("the notes text is")
    public void notesText(String expected) {
        String json = new String(api.lastResponseBytes(), StandardCharsets.UTF_8);
        assertThat(JsonPath.<String>read(json, "$.text")).isEqualTo(expand(expected));
    }

    @Then("the MCP notes text is")
    public void mcpNotesText(String expected) throws Exception {
        assertThat(JsonPath.<String>read(mcp.toolText(), "$.text")).isEqualTo(expand(expected));
    }

    private String expand(String expected) {
        return api.resolve(expected.replace("{base}", links.page(""))) + "\n";
    }
}
