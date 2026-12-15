// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.jayway.jsonpath.DocumentContext;
import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import tools.jackson.databind.json.JsonMapper;

/**
 * Exports kept by name, uploaded back to the import and compared: two exports match when they hold the same
 * items with the same links, whatever ids the items got.
 */
@RequiredArgsConstructor
public class ProjectImportSteps {

    private static final List<String> LISTS = List.of("tags", "boardColumns", "storyTemplates", "notesTemplates",
            "releases", "sprints", "features", "actors", "stories", "tasks", "acceptanceTests", "docPages",
            "comments", "attachments", "docAttachments");
    private static final Map<String, String> REFERENCES = Map.ofEntries(
            Map.entry("storyId", "stories"), Map.entry("dependsOnId", "stories"), Map.entry("sprintId", "sprints"),
            Map.entry("releaseId", "releases"), Map.entry("featureId", "features"),
            Map.entry("kanbanColumnId", "boardColumns"), Map.entry("boardColumnId", "boardColumns"),
            Map.entry("templateId", "storyTemplates"), Map.entry("actorIds", "actors"),
            Map.entry("pageId", "docPages"), Map.entry("parentId", "docPages"));
    private static final Map<String, String> TARGETS = Map.of("STORY", "stories", "TASK", "tasks",
            "FEATURE", "features", "RELEASE", "releases", "SPRINT", "sprints", "DOC_PAGE", "docPages");

    private final ApiSteps api;
    private final McpSteps mcp;
    private final UserRepository users;
    private final ProjectRepository projects;
    private final JdbcTemplate jdbc;
    private final JsonMapper json = JsonMapper.builder().build();

    private final Map<String, byte[]> exports = new HashMap<>();
    private String importId;
    private String preview;

    @Then("the client keeps the response body as the export {string}")
    public void keep(String name) {
        exports.put(name, api.lastResponseBytes());
    }

    @When("the client uploads the export {string}")
    public void upload(String name) throws Exception {
        send(export(name));
    }

    @When("the client uploads the export {string} with the field {string} set to {string}")
    public void uploadChanged(String name, String path, String value) throws Exception {
        Map<String, byte[]> entries = ProjectExportSteps.unzip(export(name));
        String document = new String(entries.get("project.json"), StandardCharsets.UTF_8);
        entries.put("project.json", JsonPath.parse(document).set(path, value).jsonString()
                .getBytes(StandardCharsets.UTF_8));
        send(zip(entries));
    }

    @When("the client uploads the export {string} with the field {string} set to the value of {string}")
    public void uploadCopied(String name, String path, String source) throws Exception {
        Map<String, byte[]> entries = ProjectExportSteps.unzip(export(name));
        DocumentContext document = JsonPath.parse(new String(entries.get("project.json"), StandardCharsets.UTF_8));
        entries.put("project.json", document.set(path, document.read(source)).jsonString()
                .getBytes(StandardCharsets.UTF_8));
        send(zip(entries));
    }

    @When("the client uploads the export {string} with the field {string} set to a column of the {word} board")
    public void uploadInColumn(String name, String path, String board) throws Exception {
        Map<String, byte[]> entries = ProjectExportSteps.unzip(export(name));
        DocumentContext document = JsonPath.parse(new String(entries.get("project.json"), StandardCharsets.UTF_8));
        List<Object> ids = document.read("$.boardColumns[?(@.board == '" + board + "')].id");
        assertThat(ids).as("columns of the " + board + " board").isNotEmpty();
        entries.put("project.json", document.set(path, ids.getFirst()).jsonString().getBytes(StandardCharsets.UTF_8));
        send(zip(entries));
    }

    @When("the client uploads the iceScrum file {string}")
    public void uploadIceScrum(String file) throws Exception {
        send(resource(file), "application/xml");
    }

    @When("the client uploads the iceScrum file {string} zipped with its attachments")
    public void uploadIceScrumZip(String file) throws Exception {
        Map<String, byte[]> entries = new LinkedHashMap<>();
        entries.put(file, resource(file));
        entries.put("attachments/101.txt", resource("attachments/101.txt"));
        send(zip(entries), "application/zip");
    }

    @When("the client creates the import with the key {string} and everyone mapped to themselves")
    public void createMapped(String key) throws Exception {
        List<Map<String, Object>> mappings = new ArrayList<>();
        List<Map<String, Object>> fileUsers = JsonPath.read(preview, "$.users");
        for (Map<String, Object> user : fileUsers) {
            Map<String, Object> mapping = new LinkedHashMap<>();
            mapping.put("fileUserId", user.get("fileUserId"));
            mapping.put("userId", users.findByUsername((String) user.get("username")).orElseThrow().getId());
            mappings.add(mapping);
        }
        create(key, mappings);
    }

    @When("the client creates the import with the key {string} and nobody mapped")
    public void createUnmapped(String key) throws Exception {
        create(key, List.of());
    }

    @When("the client creates the import with body")
    public void createWithBody(String body) throws Exception {
        api.send(request(HttpMethod.POST, "/api/v1/project-imports/" + importId)
                .contentType(MediaType.APPLICATION_JSON).content(api.resolve(body)));
    }

    @When("the client cancels the import")
    public void cancel() throws Exception {
        api.send(request(HttpMethod.DELETE, "/api/v1/project-imports/" + importId));
    }

    @Then("the import preview proposes {string} for the file user {string}")
    public void proposes(String username, String fileUsername) {
        assertThat((Object) JsonPath.read(fileUser(fileUsername), "$.proposedUser.username")).isEqualTo(username);
    }

    @Then("the import preview proposes nobody for the file user {string}")
    public void proposesNobody(String fileUsername) {
        assertThat((Object) JsonPath.read(fileUser(fileUsername), "$.proposedUser")).isNull();
    }

    @Then("the files of project {string} are charged to {string}")
    public void filesChargedTo(String key, String username) {
        assertThat(jdbc.queryForList("select u.username from item_attachment a join project p on p.id = a.project_id"
                + " left join app_user u on u.id = a.charged_to_id where p.pkey = ? union all select u.username"
                + " from doc_attachment a join project p on p.id = a.project_id left join app_user u"
                + " on u.id = a.charged_to_id where p.pkey = ?", String.class, key, key))
                .isNotEmpty().containsOnly(username);
    }

    @Then("the export {string} matches the export {string} apart from ids")
    public void matches(String copy, String original) throws IOException {
        Map<String, Object> expected = normalised(original);
        Map<String, Object> actual = normalised(copy);
        assertThat(actual.keySet()).isEqualTo(expected.keySet());
        expected.forEach((key, value) -> assertThat(actual.get(key)).as(key).isEqualTo(value));
        assertThat(ProjectExportSteps.unzip(export(copy)).size())
                .isEqualTo(ProjectExportSteps.unzip(export(original)).size());
    }

    @Then("the export {string} has the {word} item {string} with the field {string} set to {string}")
    @SuppressWarnings("unchecked")
    public void exportField(String name, String list, String item, String field, String value) throws IOException {
        assertThat(String.valueOf(named(document(name), list, item).get(field))).as("%s %s", item, field)
                .isEqualTo(value);
    }

    @Then("the export {string} has the story {string} linked to the actors {string}")
    @SuppressWarnings("unchecked")
    public void exportActors(String name, String story, String actors) throws IOException {
        Map<String, Object> document = document(name);
        List<Map<String, Object>> all = (List<Map<String, Object>>) document.get("actors");
        List<Object> ids = (List<Object>) named(document, "stories", story).get("actorIds");
        List<Object> names = ids.stream().map(id -> all.stream()
                .filter(actor -> ((Number) actor.get("id")).longValue() == ((Number) id).longValue())
                .findFirst().orElseThrow().get("name")).toList();
        assertThat(names).isEqualTo(List.of(actors.split(", ")));
    }

    @Then("the export {string} has {int} items in {string}")
    @SuppressWarnings("unchecked")
    public void exportCount(String name, int count, String list) throws IOException {
        assertThat((List<Object>) document(name).get(list)).hasSize(count);
    }

    @Then("the audit trail holds the {word} event {string} on the {word} {string}")
    public void auditedDetail(String action, String detail, String targetType, String label) {
        assertThat(jdbc.queryForList("select detail from audit_event where action = ? and target_type = ?"
                        + " and target_label = ?", String.class, action, targetType.toUpperCase(Locale.ROOT), label))
                .as("%s on %s %s", action, targetType, label).containsOnlyOnce(detail);
    }

    @Then("no project has the key {string}")
    public void noProject(String key) {
        assertThat(projects.existsByPkey(key)).isFalse();
    }

    @When("the client calls the MCP tool {string} with the export {string} and arguments")
    public void callTool(String tool, String name, String arguments) throws Exception {
        callTool(tool, export(name), arguments);
    }

    @When("the client calls the MCP tool {string} with the iceScrum file {string} and arguments")
    public void callToolWithIceScrumFile(String tool, String name, String arguments) throws Exception {
        callTool(tool, resource(name), arguments);
    }

    @SuppressWarnings("unchecked")
    private void callTool(String tool, byte[] content, String arguments) throws Exception {
        Map<String, Object> merged = new LinkedHashMap<>();
        merged.put("content", Base64.getEncoder().encodeToString(content));
        merged.putAll(json.readValue(api.resolve(arguments), Map.class));
        mcp.callTool(tool, json.writeValueAsString(merged));
    }

    private void send(byte[] zip) throws Exception {
        send(zip, "application/zip");
    }

    private void send(byte[] content, String type) throws Exception {
        api.send(request(HttpMethod.POST, "/api/v1/project-imports").contentType(type).content(content));
        String body = new String(api.lastResponseBytes(), StandardCharsets.UTF_8);
        if (body.contains("\"importId\"")) {
            preview = body;
            importId = JsonPath.read(body, "$.importId");
        }
    }

    private void create(String key, List<Map<String, Object>> mappings) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("pkey", key);
        body.put("name", JsonPath.read(preview, "$.project.name"));
        body.put("users", mappings);
        createWithBody(json.writeValueAsString(body));
    }

    private String fileUser(String username) {
        List<Map<String, Object>> found = JsonPath.read(preview, "$.users[?(@.username == '" + username + "')]");
        assertThat(found).as("file user %s", username).hasSize(1);
        return JsonPath.parse(found.getFirst()).jsonString();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> document(String name) throws IOException {
        return json.readValue(ProjectExportSteps.unzip(export(name)).get("project.json"), Map.class);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> named(Map<String, Object> document, String list, String name) {
        return ((List<Map<String, Object>>) document.get(list)).stream()
                .filter(item -> name.equals(item.get("name"))).findFirst()
                .orElseThrow(() -> new AssertionError("no " + list + " item named " + name));
    }

    private static byte[] resource(String name) throws IOException {
        try (var in = ProjectImportSteps.class.getResourceAsStream("/import/" + name)) {
            assertThat(in).as("test resource import/%s", name).isNotNull();
            return in.readAllBytes();
        }
    }

    private byte[] export(String name) {
        assertThat(exports).as("export %s", name).containsKey(name);
        return exports.get(name);
    }

    // Ids become "<list>#<position>" and every reference follows; what an import changes on purpose (key, team,
    // export metadata) is left out. Users keep their ids: they are the same accounts.
    @SuppressWarnings("unchecked")
    private Map<String, Object> normalised(String name) throws IOException {
        Map<String, Object> document = document(name);
        List.of("exportedAt", "exportedBy", "kanopVersion").forEach(document::remove);
        Map<String, Object> project = (Map<String, Object>) document.get("project");
        List.of("id", "pkey", "teamName").forEach(project::remove);
        Map<String, Map<Long, String>> keys = new HashMap<>();
        for (String list : LISTS) {
            Map<Long, String> ids = new HashMap<>();
            List<Map<String, Object>> items = (List<Map<String, Object>>) document.get(list);
            for (int index = 0; items != null && index < items.size(); index++) {
                ids.put(((Number) items.get(index).get("id")).longValue(), list + "#" + index);
            }
            keys.put(list, ids);
        }
        for (String list : LISTS) {
            List<Map<String, Object>> items = (List<Map<String, Object>>) document.get(list);
            if (items == null) {
                continue;
            }
            for (Map<String, Object> item : items) {
                String id = keys.get(list).get(((Number) item.get("id")).longValue());
                item.put("id", id);
                if (item.containsKey("file")) {
                    item.put("file", id);
                }
                if (item.get("targetId") != null) {
                    item.put("targetId", key(keys, TARGETS.get((String) item.get("targetType")), item.get("targetId")));
                }
                REFERENCES.forEach((field, kind) -> {
                    Object value = item.get(field);
                    if (value instanceof List<?> values) {
                        item.put(field, values.stream().map(reference -> key(keys, kind, reference)).toList());
                    } else if (value != null) {
                        item.put(field, key(keys, kind, value));
                    }
                });
            }
        }
        List<Object> members = new ArrayList<>((List<Object>) document.get("members"));
        members.sort(Comparator.comparing(String::valueOf));
        document.put("members", members);
        return document;
    }

    private static String key(Map<String, Map<Long, String>> keys, String kind, Object id) {
        return keys.get(kind).get(((Number) id).longValue());
    }

    private static byte[] zip(Map<String, byte[]> entries) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            for (Map.Entry<String, byte[]> entry : entries.entrySet()) {
                zip.putNextEntry(new ZipEntry(entry.getKey()));
                zip.write(entry.getValue());
                zip.closeEntry();
            }
        }
        return out.toByteArray();
    }
}
