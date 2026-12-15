// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.tbounsiar.kanop.common.Hashes;
import org.tbounsiar.kanop.support.DocAttachmentFixtures;

@RequiredArgsConstructor
public class ItemAttachmentSteps {

    private final ApiSteps api;
    private final McpSteps mcp;
    private final JdbcTemplate jdbc;

    // Always declared as a PNG: the server must read the type from the bytes, not from the label.
    @When("the client attaches {string} named {string} to the {word} {string}")
    public void attach(String fixture, String name, String type, String item) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", name, "image/png",
                DocAttachmentFixtures.named(fixture));
        api.send(multipart(HttpMethod.POST, api.resolve("/api/v1/projects/" + projectOf(type, item) + "/"
                + segment(type) + "/{" + type + ":" + item + "}/attachments")).file(file));
    }

    @Given("the file {string} is attached to the {word} {string}")
    public void attached(String name, String type, String item) {
        insert(type, item, name, DocAttachmentFixtures.PDF, null);
    }

    @Given("the file {string} is attached to the {word} {string} by {string}")
    public void attachedBy(String name, String type, String item, String username) {
        insert(type, item, name, DocAttachmentFixtures.PDF, null, username);
    }

    @Given("the {word} {string} holds {int} attachments")
    public void manyAttached(String type, String item, int count) {
        for (int index = 1; index <= count; index++) {
            insert(type, item, "file-" + index, new byte[] {1}, null);
        }
    }

    // Recorded size only: the quota adds up the size column, the stored bytes stay small.
    @Given("the {word} {string} already holds {int} MB of attachments")
    public void largeAttached(String type, String item, int megabytes) {
        insert(type, item, "large", new byte[] {1}, megabytes * 1024 * 1024);
    }

    @Given("{string} already added {int} MB of attachments to the {word} {string}")
    public void largeAddedBy(String username, int megabytes, String type, String item) {
        insert(type, item, "large-" + username, new byte[] {1}, megabytes * 1024 * 1024, username);
    }

    @Then("the {word} {string} has {int} attached file(s)")
    public void count(String type, String item, int count) {
        assertThat(jdbc.queryForObject("select count(*) from item_attachment where " + type + "_id = ?",
                Integer.class, itemId(type, item))).isEqualTo(count);
    }

    @Then("the project {string} has {int} item attachment(s)")
    public void projectCount(String key, int count) {
        assertThat(jdbc.queryForObject("select count(*) from item_attachment a join project p on p.id = a.project_id"
                + " where p.pkey = ?", Integer.class, key)).isEqualTo(count);
        assertThat(jdbc.queryForObject("select count(*) from item_attachment_content c where not exists"
                + " (select 1 from item_attachment a where a.id = c.attachment_id)", Integer.class)).isZero();
    }

    @Then("the response body is the fixture {string}")
    public void bodyIsFixture(String fixture) {
        assertThat(api.lastResponseBytes()).isEqualTo(DocAttachmentFixtures.named(fixture));
    }

    @Then("the MCP tool result field {string} is the base64 of the fixture {string}")
    public void mcpContent(String path, String fixture) throws Exception {
        mcp.toolField(path, Base64.getEncoder().encodeToString(DocAttachmentFixtures.named(fixture)));
    }

    private void insert(String type, String item, String name, byte[] content, Integer size) {
        insert(type, item, name, content, size, null);
    }

    private void insert(String type, String item, String name, byte[] content, Integer size, String addedBy) {
        Long itemId = itemId(type, item);
        Long projectId = Long.valueOf(projectOf(type, item));
        Timestamp now = Timestamp.from(Instant.now());
        jdbc.update("insert into item_attachment (version, created_at, updated_at, project_id, " + type + "_id, name,"
                + " content_type, size, sha256, created_by_id, charged_to_id) values (0, ?, ?, ?, ?, ?, ?, ?, ?,"
                + " (select id from app_user where username = ?), (select id from app_user where username = ?))", now, now, projectId, itemId, name,
                "application/pdf", size == null ? content.length : size, Hashes.sha256Hex(content), addedBy, addedBy);
        Long id = jdbc.queryForObject("select max(id) from item_attachment where " + type + "_id = ?", Long.class,
                itemId);
        jdbc.update("insert into item_attachment_content (attachment_id, content) values (?, ?)", id, content);
    }

    private Long itemId(String type, String item) {
        return Long.valueOf(api.resolve("{" + type + ":" + item + "}"));
    }

    private String projectOf(String type, String item) {
        String sql = "sprint".equals(type)
                ? "select r.project_id from sprint s join project_release r on r.id = s.release_id where s.id = ?"
                : "select project_id from " + table(type) + " where id = ?";
        return String.valueOf(jdbc.queryForObject(sql, Long.class, itemId(type, item)));
    }

    private static String table(String type) {
        return "release".equals(type) ? "project_release" : type;
    }

    private static String segment(String type) {
        return switch (type) {
            case "story" -> "stories";
            case "task" -> "tasks";
            case "feature" -> "features";
            case "release" -> "releases";
            case "sprint" -> "sprints";
            default -> throw new IllegalArgumentException(type);
        };
    }
}
