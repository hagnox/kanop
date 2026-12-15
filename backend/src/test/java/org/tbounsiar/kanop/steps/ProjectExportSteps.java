// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Then;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.support.DocAttachmentFixtures;

@RequiredArgsConstructor
public class ProjectExportSteps {

    private final ApiSteps api;
    private final McpSteps mcp;
    private final JdbcTemplate jdbc;

    private Map<String, byte[]> entries;

    @Then("the response body is a project export")
    public void responseIsExport() throws IOException {
        entries = unzip(api.lastResponseBytes());
        assertThat(entries).containsKey("project.json");
    }

    @Then("the MCP tool result is a project export")
    public void toolResultIsExport() throws Exception {
        String content = JsonPath.read(mcp.toolText(), "$.content");
        byte[] zip = Base64.getDecoder().decode(content);
        assertThat(JsonPath.<Integer>read(mcp.toolText(), "$.size")).isEqualTo(zip.length);
        entries = unzip(zip);
        assertThat(entries).containsKey("project.json");
    }

    @Then("the export field {string} is {string}")
    public void field(String path, String expected) {
        assertThat(String.valueOf(read(path))).isEqualTo(api.resolve(expected));
    }

    @Then("the export field {string} has {int} item(s)")
    public void size(String path, int expected) {
        assertThat((List<?>) read(path)).hasSize(expected);
    }

    @Then("the export field {string} is the id of the export field {string}")
    public void sameId(String path, String target) {
        assertThat(String.valueOf(read(path))).isEqualTo(String.valueOf(read(target)));
    }

    @Then("the export field {string} is the id of the export user {string}")
    public void userId(String path, String username) {
        assertThat(String.valueOf(read(path))).isEqualTo(String.valueOf(user(username).get("id")));
    }

    @Then("the export user {string} has the email {string}")
    public void userEmail(String username, String email) {
        assertThat(user(username)).containsEntry("email", email).doesNotContainKeys("password", "passwordHash");
    }

    private Map<String, Object> user(String username) {
        List<Map<String, Object>> users = JsonPath.read(document(), "$.users[?(@.username == '" + username + "')]");
        assertThat(users).as("user %s in the export", username).hasSize(1);
        return users.getFirst();
    }

    // The entry is named after the attachment's id in the file, which the document gives.
    @Then("the export holds the file of the export field {string} with the fixture {string}")
    public void file(String path, String fixture) {
        String name = String.valueOf(read(path));
        assertThat(entries).containsKey(name);
        assertThat(entries.get(name)).isEqualTo(DocAttachmentFixtures.named(fixture));
    }

    @Then("the export holds {int} entries")
    public void entryCount(int expected) {
        assertThat(entries).hasSize(expected);
    }

    @Then("the audit trail holds {int} {word} event(s) by {string} on the project {string}")
    public void audited(int count, String action, String username, String key) {
        assertThat(jdbc.queryForObject("select count(*) from audit_event where action = ? and actor_name = ?"
                + " and target_type = 'PROJECT' and target_label = ?", Integer.class, action, username, key))
                .isEqualTo(count);
    }

    private Object read(String path) {
        return JsonPath.read(document(), path);
    }

    private String document() {
        assertThat(entries).as("no export read yet").isNotNull();
        return new String(entries.get("project.json"), StandardCharsets.UTF_8);
    }

    static Map<String, byte[]> unzip(byte[] zip) throws IOException {
        Map<String, byte[]> result = new LinkedHashMap<>();
        try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(zip))) {
            ZipEntry entry;
            while ((entry = in.getNextEntry()) != null) {
                result.put(entry.getName(), in.readAllBytes());
            }
        }
        return result;
    }
}
