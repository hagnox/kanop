// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ScmConnectionRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.service.ScmNames;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.WebhookRelay;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * What the live forge scenarios (GitLabLiveSteps, ForgejoLiveSteps) share: Kanop API calls as the logged-in
 * client, story references and branch names, the webhook relay and the steps that do not depend on the forge.
 */
public class LiveScmSteps {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final Context context;
    private final ApiSteps apiSteps;
    private final WebApplicationContext applicationContext;
    private final JsonMapper jsonMapper;
    private final ProjectRepository projectRepository;
    private final StoryRepository storyRepository;
    private final ScmConnectionRepository connectionRepository;
    private final ScmNames scmNames;
    private long liveIssue;
    private String liveIssueLabel;

    public LiveScmSteps(Context context, ApiSteps apiSteps, WebApplicationContext applicationContext,
                        JsonMapper jsonMapper, ProjectRepository projectRepository, StoryRepository storyRepository,
                        ScmConnectionRepository connectionRepository, ScmNames scmNames) {
        this.context = context;
        this.apiSteps = apiSteps;
        this.applicationContext = applicationContext;
        this.jsonMapper = jsonMapper;
        this.projectRepository = projectRepository;
        this.storyRepository = storyRepository;
        this.connectionRepository = connectionRepository;
        this.scmNames = scmNames;
    }

    @Given("the live GitLab/Forgejo repository {string} is linked to the connection {string}")
    public void link(String fullPath, String connection) throws Exception {
        Long connectionId = connectionId(connection);
        Long projectId = connectionRepository.findById(connectionId).orElseThrow().getProject().getId();
        post("/api/v1/projects/" + projectId + "/scm/repositories", jsonMapper.writeValueAsString(Map.of(
                "connectionId", connectionId, "fullPath", fullPath)), 201);
    }

    @Then("within {int} seconds the story {string} has a COMMIT link, an ACTIVE BRANCH link and a MERGED REVIEW link")
    public void traced(int seconds, String storyName) throws Exception {
        long deadline = System.currentTimeMillis() + seconds * 1000L;
        Set<String> seen = Set.of();
        while (System.currentTimeMillis() < deadline) {
            seen = kinds(devLinks(storyName));
            if (seen.containsAll(Set.of("COMMIT", "BRANCH:ACTIVE", "REVIEW:MERGED"))) {
                return;
            }
            Thread.sleep(1000);
        }
        fail("Development links after " + seconds + " s: " + seen);
    }

    /** The issue a forge step created on the live forge, with a label of its own so a listing finds only it. */
    void liveIssue(long number, String label) {
        liveIssue = number;
        liveIssueLabel = label;
    }

    @When("the client lists the issues of {string} in {string} with the label of the live issue")
    public void listLiveIssues(String fullPath, String pkey) throws Exception {
        apiSteps.call("GET", "/api/v1/projects/" + projectId(pkey) + "/scm/repositories/"
                + apiSteps.resolve("{repository:" + fullPath + "}") + "/issues?label=" + liveIssueLabel);
    }

    @When("the client imports the live issue of {string} into {string}")
    public void importLiveIssue(String fullPath, String pkey) throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/projects/" + projectId(pkey) + "/scm/repositories/"
                + apiSteps.resolve("{repository:" + fullPath + "}") + "/issues/import",
                "{\"numbers\": [" + liveIssue + "]}");
    }

    @Then("the response field {string} is the number of the live issue")
    public void liveIssueNumber(String path) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(liveIssue));
    }

    /** The development links of the story and of its tasks, read through the API as the logged-in client. */
    JsonNode devLinks(String storyName) throws Exception {
        Story story = story(storyName);
        apiSteps.call("GET", "/api/v1/projects/" + story.getProject().getId() + "/scm/stories/" + story.getId()
                + "/dev-links");
        return response(200);
    }

    JsonNode get(String path) throws Exception {
        apiSteps.call("GET", path);
        return response(200);
    }

    JsonNode post(String path, String body, int expected) throws Exception {
        context.setResult(null);
        apiSteps.callWithBody("POST", path, body);
        return response(expected);
    }

    JsonNode lastResponse() throws Exception {
        return response(200);
    }

    private JsonNode response(int expected) throws Exception {
        var response = context.getResult().andReturn().getResponse();
        int status = response.getStatus();
        assertTrue(status == expected, () -> "Kanop answered " + status + " instead of " + expected);
        return jsonMapper.readTree(response.getContentAsByteArray());
    }

    WebhookRelay relay() throws Exception {
        return new WebhookRelay(MockMvcBuilders.webAppContextSetup(applicationContext)
                .apply(SecurityMockMvcConfigurers.springSecurity()).build());
    }

    Long connectionId(String connection) {
        return Long.valueOf(apiSteps.resolve("{connection:" + connection + "}"));
    }

    String branchName(String storyName) {
        Story story = story(storyName);
        return scmNames.branchName(story.getProject().getId(), story.getUid(), story.getName());
    }

    String reference(String storyName) {
        Story story = story(storyName);
        return scmNames.storyReference(story.getProject().getId(), story.getUid());
    }

    // Only the project id is read from the lazy project reference (no session here).
    private Story story(String name) {
        return storyRepository.findAll().stream().filter(item -> item.getName().equals(name)).findFirst()
                .orElseThrow();
    }

    Long projectId(String pkey) {
        return projectRepository.findByPkey(pkey).orElseThrow().getId();
    }

    JsonMapper jsonMapper() {
        return jsonMapper;
    }

    String json(Object value) {
        return jsonMapper.writeValueAsString(value);
    }

    static Set<String> kinds(JsonNode links) {
        Set<String> kinds = new LinkedHashSet<>();
        for (JsonNode link : links.values()) {
            String kind = link.path("kind").asString();
            kinds.add(kind);
            if (!link.path("state").isNull()) {
                kinds.add(kind + ":" + link.path("state").asString());
            }
        }
        return kinds;
    }

    static byte[] randomBytes(int size) {
        byte[] bytes = new byte[size];
        RANDOM.nextBytes(bytes);
        return bytes;
    }

    static String randomHex(int size) {
        return HexFormat.of().formatHex(randomBytes(size));
    }

    static String env(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? fallback : value;
    }

    static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalStateException(name + " is not set");
        }
        return value;
    }
}
