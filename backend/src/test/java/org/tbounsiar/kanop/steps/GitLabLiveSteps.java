// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Assumptions;
import org.tbounsiar.kanop.support.LiveForge;
import org.tbounsiar.kanop.support.WebhookRelay;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;
import static org.tbounsiar.kanop.steps.LiveScmSteps.env;
import static org.tbounsiar.kanop.steps.LiveScmSteps.randomBytes;
import static org.tbounsiar.kanop.steps.LiveScmSteps.randomHex;
import static org.tbounsiar.kanop.steps.LiveScmSteps.required;

/**
 * Opt-in round trip against the local GitLab (docker/compose.gitlab.yml), tag @gitlab-live, run
 * only with KANOP_E2E_GITLAB=1. GITLAB_KANOP_TOKEN is the Kanop connection credential (Developer);
 * GITLAB_ROOT_TOKEN creates the webhook (Maintainer needed), plays the developer pushing and
 * merging, and removes the hook and branches afterwards. Tokens come from the environment only.
 */
public class GitLabLiveSteps {

    private static final String DEFAULT_URL = "http://127.0.0.1:8929";
    private static final String DEFAULT_HOOK_HOST = "host.docker.internal";

    private final LiveScmSteps live;
    private final JsonMapper jsonMapper;

    private LiveForge gitLab;
    private WebhookRelay relay;
    private final Map<String, List<Long>> hooks = new LinkedHashMap<>();
    private final Map<String, Set<String>> branches = new LinkedHashMap<>();
    private String sourceBranch;
    private String targetBranch;
    private long mergeRequest;
    private String livePath;
    private String webhookSecret;
    private final Map<String, List<Long>> issues = new LinkedHashMap<>();

    public GitLabLiveSteps(LiveScmSteps live, JsonMapper jsonMapper) {
        this.live = live;
        this.jsonMapper = jsonMapper;
    }

    @Before(value = "@gitlab-live", order = 1)
    public void start() throws Exception {
        Assumptions.assumeTrue("1".equals(System.getenv("KANOP_E2E_GITLAB")), "KANOP_E2E_GITLAB=1 not set");
        gitLab = LiveForge.gitLab(env("KANOP_E2E_GITLAB_URL", DEFAULT_URL), required("GITLAB_ROOT_TOKEN"), jsonMapper);
        relay = live.relay();
    }

    @After(value = "@gitlab-live", order = 20_000)
    public void cleanUp() {
        if (gitLab == null) {
            return;
        }
        hooks.forEach((path, ids) -> ids.forEach(id ->
                gitLab.call("DELETE", project(path) + "/hooks/" + id, null)));
        issues.forEach((path, iids) -> iids.forEach(iid ->
                gitLab.call("DELETE", project(path) + "/issues/" + iid, null)));
        branches.forEach((path, names) -> names.forEach(name ->
                gitLab.call("DELETE", project(path) + "/repository/branches/" + LiveForge.encode(name), null)));
        if (relay != null) {
            relay.close();
        }
    }

    @Given("the project {string} has a live GitLab connection {string}")
    public void connection(String pkey, String name) throws Exception {
        byte[] key = randomBytes(32);
        webhookSecret = "whsec_" + Base64.getEncoder().encodeToString(key);
        String body = jsonMapper.writeValueAsString(Map.of("type", "GITLAB", "name", name, "baseUrl", gitLab.baseUrl(),
                "apiCredential", required("GITLAB_KANOP_TOKEN"), "webhookSecret", webhookSecret));
        live.post("/api/v1/projects/" + live.projectId(pkey) + "/scm/connections", body, 201);
    }

    @Given("the live GitLab repository {string} sends its webhooks to the connection {string}")
    public void webhook(String fullPath, String connection) {
        String url = "http://" + env("KANOP_E2E_GITLAB_HOOK_HOST", DEFAULT_HOOK_HOST) + ":" + relay.port()
                + "/api/v1/scm/webhooks/" + live.connectionId(connection);
        Map<String, Object> hook = new LinkedHashMap<>();
        hook.put("url", url);
        hook.put("signing_token", webhookSecret);
        hook.put("push_events", true);
        hook.put("tag_push_events", true);
        hook.put("merge_requests_events", true);
        hook.put("enable_ssl_verification", false);
        JsonNode created = gitLab.require("POST", project(fullPath) + "/hooks", hook);
        hooks.computeIfAbsent(fullPath, path -> new ArrayList<>()).add(created.path("id").asLong());
    }

    @When("a commit referencing the story {string} is pushed to a new branch of {string} on GitLab")
    public void push(String storyName, String fullPath) {
        livePath = fullPath;
        String reference = live.reference(storyName);
        String suffix = randomHex(4);
        targetBranch = "kanop-live/target-" + suffix;
        sourceBranch = "kanop-live/" + reference + "-" + suffix;
        String main = gitLab.require("GET", project(fullPath), null).path("default_branch").asString();
        gitLab.require("POST", project(fullPath) + "/repository/branches", Map.of("branch", targetBranch, "ref", main));
        remember(fullPath, targetBranch);
        remember(fullPath, sourceBranch);
        gitLab.require("POST", project(fullPath) + "/repository/commits", Map.of(
                "branch", sourceBranch, "start_branch", targetBranch,
                "commit_message", reference + " live traceability commit",
                "actions", List.of(Map.of("action", "create", "file_path", "kanop-live/" + suffix + ".txt",
                        "content", "Kanop live test " + suffix + "\n"))));
    }

    @When("a merge request of that branch referencing the story {string} is opened and merged on GitLab")
    public void merge(String storyName) throws InterruptedException {
        JsonNode created = gitLab.require("POST", project(livePath) + "/merge_requests", Map.of(
                "source_branch", sourceBranch, "target_branch", targetBranch,
                "title", live.reference(storyName) + " live merge request", "remove_source_branch", false));
        mergeRequest = created.path("iid").asLong();
        // The project deletes merged source branches by default: the step checks the branch link stays ACTIVE.
        long deadline = System.currentTimeMillis() + 60_000;
        while (true) {
            LiveForge.Answer merged = gitLab.call("PUT", project(livePath) + "/merge_requests/" + mergeRequest
                    + "/merge", Map.of("should_remove_source_branch", false));
            if (merged.ok()) {
                return;
            }
            // GitLab answers 405/422 while it is still checking mergeability.
            if (System.currentTimeMillis() > deadline) {
                fail("The merge request could not be merged: " + merged.status());
            }
            Thread.sleep(1000);
        }
    }

    @Then("within {int} seconds the merge request has a Kanop comment referencing the story {string}")
    public void commented(int seconds, String storyName) throws InterruptedException {
        long deadline = System.currentTimeMillis() + seconds * 1000L;
        while (System.currentTimeMillis() < deadline) {
            JsonNode notes = gitLab.require("GET", project(livePath) + "/merge_requests/" + mergeRequest + "/notes", null);
            for (JsonNode note : notes.values()) {
                String body = note.path("body").asString("");
                if (body.startsWith("Linked to Kanop:") && body.contains("[" + live.reference(storyName) + "]")) {
                    return;
                }
            }
            Thread.sleep(1000);
        }
        fail("No Kanop comment on the merge request after " + seconds + " s");
    }

    @Given("the live GitLab repositories {string} and {string} have no branch for the story {string}")
    public void noBranch(String first, String second, String storyName) {
        String name = live.branchName(storyName);
        for (String path : List.of(first, second)) {
            gitLab.call("DELETE", project(path) + "/repository/branches/" + LiveForge.encode(name), null);
            remember(path, name);
        }
    }

    @Then("the live GitLab repository {string} has the branch of the story {string}")
    public void hasBranch(String fullPath, String storyName) {
        JsonNode branch = gitLab.require("GET", project(fullPath) + "/repository/branches/"
                + LiveForge.encode(live.branchName(storyName)), null);
        assertEquals(live.branchName(storyName), branch.path("name").asString());
    }

    @Given("a GitLab issue {string} labelled {string} exists in {string}")
    public void issue(String title, String labels, String fullPath) {
        String liveLabel = "kanop-live-" + randomHex(4);
        JsonNode created = gitLab.require("POST", project(fullPath) + "/issues", Map.of("title", title,
                "description", "Created by the Kanop live test", "labels", labels + "," + liveLabel));
        long number = created.path("iid").asLong();
        issues.computeIfAbsent(fullPath, path -> new ArrayList<>()).add(number);
        live.liveIssue(number, liveLabel);
    }

    private void remember(String fullPath, String branch) {
        branches.computeIfAbsent(fullPath, path -> new LinkedHashSet<>()).add(branch);
    }

    private static String project(String fullPath) {
        return "/projects/" + LiveForge.encode(fullPath);
    }
}
