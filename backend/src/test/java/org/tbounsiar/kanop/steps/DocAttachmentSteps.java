// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import javax.xml.parsers.DocumentBuilderFactory;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.WebApplicationContext;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;
import org.tbounsiar.kanop.api.service.DocAttachmentSanitizer;
import org.tbounsiar.kanop.api.service.DocAttachmentService;
import org.tbounsiar.kanop.common.Hashes;
import org.tbounsiar.kanop.config.DocsProperties;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.security.DrawioOrigin;
import org.tbounsiar.kanop.support.DocAttachmentFixtures;
import org.tbounsiar.kanop.support.PhotoFixtures;

@RequiredArgsConstructor
public class DocAttachmentSteps {

    private final ApiSteps api;
    private final McpSteps mcp;
    private final JdbcTemplate jdbc;
    private final WebApplicationContext webApplicationContext;

    private DrawioOrigin saved;

    @After
    public void restoreDrawio() {
        if (saved != null) {
            ReflectionTestUtils.setField(service(), "drawio", saved);
            saved = null;
        }
    }

    @Given("draw.io is enabled on the running application")
    public void enableDrawio() {
        if (saved == null) {
            saved = (DrawioOrigin) ReflectionTestUtils.getField(service(), "drawio");
        }
        ReflectionTestUtils.setField(service(), "drawio", new DrawioOrigin(
                new DocsProperties(null, new DocsProperties.Drawio("https://embed.diagrams.net")),
                webApplicationContext.getBean(KanopProperties.class)));
    }

    @Given("the image {string} is attached to the doc page {string}")
    public void imageAttached(String name, String page) {
        insert(page, name, "IMAGE", "image/png", PhotoFixtures.png(20, 10), null);
    }

    @Given("the diagram {string} is attached to the doc page {string}")
    public void diagramAttached(String name, String page) {
        insert(page, name, "DRAWIO", "image/svg+xml", DocAttachmentFixtures.named("a draw.io diagram"), null);
    }

    // Stored as an upload stores it, cleaned: a round trip through export and import then gives the same bytes.
    @Given("the cleaned diagram {string} is attached to the doc page {string}")
    public void cleanedDiagramAttached(String name, String page) {
        cleanedDiagramAttachedBy(name, page, null);
    }

    @Given("the cleaned diagram {string} is attached to the doc page {string} by {string}")
    public void cleanedDiagramAttachedBy(String name, String page, String username) {
        byte[] clean = webApplicationContext.getBean(DocAttachmentSanitizer.class)
                .sanitize(DocAttachmentKind.DRAWIO, DocAttachmentFixtures.named("a draw.io diagram")).content();
        insert(page, name, "DRAWIO", "image/svg+xml", clean, null, username);
    }

    @Given("the doc page {string} holds {int} attachments")
    public void manyAttached(String page, int count) {
        for (int index = 1; index <= count; index++) {
            insert(page, "file-" + index, "IMAGE", "image/png", new byte[] {1}, null);
        }
    }

    // Recorded sizes only: the quota adds up the size column, the stored bytes stay small.
    @Given("the doc page {string} already holds {int} MB of attachments")
    public void largeAttached(String page, int megabytes) {
        insert(page, "large", "IMAGE", "image/png", new byte[] {1}, megabytes * 1024 * 1024);
    }

    @Given("{string} already added {int} MB of attachments to the doc page {string}")
    public void largeAddedBy(String username, int megabytes, String page) {
        insert(page, "large-" + username, "IMAGE", "image/png", new byte[] {1}, megabytes * 1024 * 1024, username);
    }

    // Always declared as a PNG: the server must judge the bytes, not the label.
    @When("the client attaches {string} as {word} named {string} to the doc page {string}")
    public void attach(String fixture, String kind, String name, String page) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", name, "image/png",
                DocAttachmentFixtures.named(fixture));
        api.send(multipart(HttpMethod.POST, containerPath(page) + "/pages/" + pageId(page) + "/attachments")
                .file(file).param("kind", kind));
    }

    @When("the client replaces the attachment {string} with {string}")
    public void replace(String name, String fixture) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "other.png", "image/png",
                DocAttachmentFixtures.named(fixture));
        Long id = attachmentId(name);
        api.send(multipart(HttpMethod.PUT, attachmentPath(id) + "/content").file(file));
    }

    @When("the client calls the MCP tool {string} with the file {string} and arguments")
    public void callToolWithFile(String tool, String fixture, String arguments) throws Exception {
        mcp.callTool(tool, arguments.replace("{file}",
                Base64.getEncoder().encodeToString(DocAttachmentFixtures.named(fixture))));
    }

    @Then("the response body is the stored content of the attachment {string}")
    public void bodyIsContent(String name) {
        assertThat(api.lastResponseBytes()).isEqualTo(content(name));
    }

    @Then("the response field {string} is the content URL of the attachment {string}")
    public void contentUrl(String path, String name) throws Exception {
        Long id = attachmentId(name);
        String sha256 = jdbc.queryForObject("select sha256 from doc_attachment where id = ?", String.class, id);
        api.responseField(path, attachmentPath(id) + "/content?v=" + sha256.substring(0, 16));
    }

    @Then("the MCP tool result field {string} is the stored content of the attachment {string}")
    public void mcpContent(String path, String name) throws Exception {
        mcp.toolField(path, Base64.getEncoder().encodeToString(content(name)));
    }

    @Then("the doc page {string} has {int} attachment(s)")
    public void count(String page, int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_attachment where page_id = ?", Integer.class,
                pageId(page))).isEqualTo(count);
    }

    @Then("the project {string} has {int} attachment(s)")
    public void projectCount(String key, int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_attachment a join project p on p.id = a.project_id"
                + " where p.pkey = ?", Integer.class, key)).isEqualTo(count);
        assertThat(jdbc.queryForObject("select count(*) from doc_attachment_content c where not exists"
                + " (select 1 from doc_attachment a where a.id = c.attachment_id)", Integer.class)).isZero();
    }

    @Then("the stored attachment {string} contains {string}")
    public void contains(String name, String text) {
        assertThat(new String(content(name), StandardCharsets.UTF_8)).contains(text);
    }

    @Then("the stored attachment {string} does not contain {string}")
    public void doesNotContain(String name, String text) {
        assertThat(new String(content(name), StandardCharsets.UTF_8)).doesNotContain(text);
    }

    @Then("the stored attachment {string} keeps the draw.io diagram source")
    public void keepsSource(String name) throws Exception {
        assertThat(DocumentBuilderFactory.newDefaultNSInstance().newDocumentBuilder()
                .parse(new ByteArrayInputStream(content(name))).getDocumentElement().getAttribute("content"))
                .isEqualTo(DocAttachmentFixtures.DIAGRAM_SOURCE);
    }

    @Then("the stored attachment {string} holds no metadata")
    public void noMetadata(String name) {
        assertThat(new String(content(name), StandardCharsets.ISO_8859_1)).doesNotContain(PhotoFixtures.SECRET);
    }

    private void insert(String page, String name, String kind, String type, byte[] content, Integer size) {
        insert(page, name, kind, type, content, size, null);
    }

    private void insert(String page, String name, String kind, String type, byte[] content, Integer size,
                        String addedBy) {
        Long pageId = pageId(page);
        Timestamp now = Timestamp.from(Instant.now());
        Map<String, Object> container = jdbc.queryForMap("select project_id, space_id from doc_page where id = ?",
                pageId);
        jdbc.update("insert into doc_attachment (version, created_at, updated_at, project_id, space_id, page_id,"
                + " kind, name, content_type, size, sha256, created_by_id, charged_to_id) values (0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,"
                + " (select id from app_user where username = ?), (select id from app_user where username = ?))", now, now,
                container.get("project_id"), container.get("space_id"), pageId, kind, name, type,
                size == null ? content.length : size, Hashes.sha256Hex(content), addedBy, addedBy);
        Long id = jdbc.queryForObject("select max(id) from doc_attachment where page_id = ?", Long.class, pageId);
        jdbc.update("insert into doc_attachment_content (attachment_id, content) values (?, ?)", id, content);
    }

    private byte[] content(String name) {
        return jdbc.queryForObject("select content from doc_attachment_content where attachment_id = ?",
                byte[].class, attachmentId(name));
    }

    private Long attachmentId(String name) {
        return jdbc.queryForObject("select id from doc_attachment where name = ? order by id limit 1", Long.class,
                name);
    }

    private Long pageId(String title) {
        return jdbc.queryForObject("select id from doc_page where title = ? order by id limit 1", Long.class, title);
    }

    // The documentation root of the page's project or space.
    private String containerPath(String title) {
        Map<String, Object> row = jdbc.queryForMap("select project_id, space_id from doc_page where id = ?",
                pageId(title));
        return row.get("space_id") != null ? "/api/v1/doc-spaces/" + row.get("space_id")
                : "/api/v1/projects/" + row.get("project_id") + "/docs";
    }

    private String attachmentPath(Long id) {
        Map<String, Object> row = jdbc.queryForMap("select project_id, space_id from doc_attachment where id = ?",
                id);
        return (row.get("space_id") != null ? "/api/v1/doc-spaces/" + row.get("space_id")
                : "/api/v1/projects/" + row.get("project_id") + "/docs") + "/attachments/" + id;
    }

    private Object service() {
        return AopTestUtils.getUltimateTargetObject(webApplicationContext.getBean(DocAttachmentService.class));
    }
}
