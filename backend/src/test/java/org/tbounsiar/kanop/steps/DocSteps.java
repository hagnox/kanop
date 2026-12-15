// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageVersion;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.DocPageVersionRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@RequiredArgsConstructor
public class DocSteps {

    private final ProjectRepository projectRepository;
    private final DocPageRepository pageRepository;
    private final DocPageVersionRepository versionRepository;
    private final JdbcTemplate jdbc;
    private final ApiSteps api;

    @Given("the doc page {string} exists in project {string}")
    public void rootPageExists(String title, String key) {
        createPage(title, key, null);
    }

    @Given("the doc page {string} exists under {string} in project {string}")
    public void childPageExists(String title, String parentTitle, String key) {
        createPage(title, key, parentTitle);
    }

    // Rows written in one batch: going through the API page by page would take minutes for a full project.
    @Given("the project {string} already holds {int} doc pages")
    public void manyPages(String key, int count) {
        Long projectId = projectRepository.findByPkey(key).orElseThrow().getId();
        int first = pageRepository.findMaxUid(projectId).orElse(0) + 1;
        Timestamp now = Timestamp.from(Instant.now());
        List<Object[]> rows = IntStream.range(first, first + count)
                .mapToObj(uid -> new Object[] {now, now, projectId, uid, uid, "Filler " + uid})
                .toList();
        jdbc.batchUpdate("insert into doc_page (version, created_at, updated_at, project_id, uid, rank, title, body,"
                + " current_version) values (0, ?, ?, ?, ?, ?, ?, '', 1)", rows);
    }

    @Given("the doc page {string} already has {int} versions")
    public void manyVersions(String title, int count) {
        Long pageId = pageId(title);
        Timestamp now = Timestamp.from(Instant.now());
        List<Object[]> rows = IntStream.rangeClosed(2, count)
                .mapToObj(number -> new Object[] {now, pageId, number, title, "Body " + number})
                .toList();
        jdbc.batchUpdate("insert into doc_page_version (created_at, page_id, number, title, body)"
                + " values (?, ?, ?, ?, ?)", rows);
        jdbc.update("update doc_page set current_version = ?, body = ? where id = ?", count, "Body " + count, pageId);
    }

    @When("the client saves the doc page {string} at version {int} with a body of {int} bytes")
    public void saveLargeBody(String title, int baseVersion, int bytes) throws Exception {
        Long pageId = pageId(title);
        Long projectId = jdbc.queryForObject("select project_id from doc_page where id = ?", Long.class, pageId);
        String body = "{\"title\": \"" + title + "\", \"baseVersion\": " + baseVersion + ", \"body\": \""
                + "é".repeat(bytes / 2) + "x".repeat(bytes % 2) + "\"}";
        api.send(put("/api/v1/projects/" + projectId + "/docs/pages/" + pageId)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @When("the client saves the doc page {string} at version {int} with {int} lines starting with {string}")
    public void saveManyLines(String title, int baseVersion, int count, String prefix) throws Exception {
        Long pageId = pageId(title);
        Long projectId = jdbc.queryForObject("select project_id from doc_page where id = ?", Long.class, pageId);
        String lines = IntStream.rangeClosed(1, count).mapToObj(index -> prefix + " " + index)
                .collect(Collectors.joining("\\n"));
        String body = "{\"title\": \"" + title + "\", \"baseVersion\": " + baseVersion + ", \"body\": \"" + lines
                + "\"}";
        api.send(put("/api/v1/projects/" + projectId + "/docs/pages/" + pageId)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @When("the client replaces {string} by {string} in the doc page {string} at version {int}")
    public void replaceFragment(String original, String replacement, String title, int baseVersion)
            throws Exception {
        Long pageId = pageId(title);
        Long projectId = jdbc.queryForObject("select project_id from doc_page where id = ?", Long.class, pageId);
        String body = "{\"baseVersion\": " + baseVersion + ", \"original\": \"" + original
                + "\", \"replacement\": \"" + replacement + "\"}";
        api.send(patch("/api/v1/projects/" + projectId + "/docs/pages/" + pageId + "/body")
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    @Then("the doc page {string} has {int} versions")
    public void versionCount(String title, int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_page_version where page_id = ?", Integer.class,
                pageId(title))).isEqualTo(count);
    }

    @Then("the versions of the doc page {string} go from {int} to {int}")
    public void versionRange(String title, int oldest, int newest) {
        Long pageId = pageId(title);
        assertThat(jdbc.queryForObject("select min(number) from doc_page_version where page_id = ?", Integer.class,
                pageId)).isEqualTo(oldest);
        assertThat(jdbc.queryForObject("select max(number) from doc_page_version where page_id = ?", Integer.class,
                pageId)).isEqualTo(newest);
    }

    @Then("the project {string} has {int} doc pages")
    public void pageCount(String key, int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_page p join project pr on pr.id = p.project_id"
                + " where pr.pkey = ?", Integer.class, key)).isEqualTo(count);
    }

    @Then("the project {string} has {int} doc page versions")
    public void versionCountOfProject(String key, int count) {
        assertThat(jdbc.queryForObject("select count(*) from doc_page_version v join doc_page p on p.id = v.page_id"
                + " join project pr on pr.id = p.project_id where pr.pkey = ?", Integer.class, key)).isEqualTo(count);
    }

    private void createPage(String title, String key, String parentTitle) {
        Project project = projectRepository.findByPkey(key).orElseThrow();
        DocPage parent = parentTitle == null ? null : pageRepository.findById(pageId(parentTitle)).orElseThrow();
        DocPage page = new DocPage();
        page.setProject(project);
        page.setParent(parent);
        page.setUid(pageRepository.findMaxUid(project.getId()).orElse(0) + 1);
        page.setRank((parent == null ? pageRepository.findRoots(project.getId())
                : pageRepository.findChildren(parent.getId())).size() + 1);
        page.setTitle(title);
        page.setBody("Body of " + title);
        page.setCurrentVersion(1);
        pageRepository.save(page);
        DocPageVersion version = new DocPageVersion();
        version.setPage(page);
        version.setNumber(1);
        version.setTitle(title);
        version.setBody(page.getBody());
        versionRepository.save(version);
    }

    private Long pageId(String title) {
        return jdbc.queryForObject("select id from doc_page where title = ? order by id limit 1", Long.class, title);
    }
}
