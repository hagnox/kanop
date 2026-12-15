// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.nio.charset.StandardCharsets;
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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.fail;
import static org.tbounsiar.kanop.steps.LiveScmSteps.env;
import static org.tbounsiar.kanop.steps.LiveScmSteps.randomHex;
import static org.tbounsiar.kanop.steps.LiveScmSteps.required;

/**
 * Opt-in round trip against the local Forgejo (docker/compose.forgejo.yml with its runner, profile ci), tag
 * @forgejo-live, run only with KANOP_E2E_FORGEJO=1. FORGEJO_KANOP_TOKEN (user kanop-bot, write on the repositories)
 * is the Kanop connection credential; FORGEJO_ADMIN_TOKEN (user kanop-admin) creates the webhook, plays the
 * developer and cleans up. Tokens come from the environment only.
 */
public class ForgejoLiveSteps {

    private static final String DEFAULT_URL = "http://127.0.0.1:3300";
    private static final String DEFAULT_HOOK_HOST = "host.docker.internal";
    private static final List<String> HOOK_EVENTS = List.of("push", "create", "delete", "pull_request",
            "pull_request_sync", "workflow_run_waiting", "workflow_run_blocked", "workflow_run_running",
            "workflow_run_success", "workflow_run_failure", "workflow_run_cancelled", "workflow_run_skipped");

    private final LiveScmSteps live;

    private LiveForge forgejo;
    private WebhookRelay relay;
    private final Map<String, List<Long>> hooks = new LinkedHashMap<>();
    private final Map<String, Set<String>> branches = new LinkedHashMap<>();
    private final Map<String, Set<String>> tags = new LinkedHashMap<>();
    private final Map<String, List<Long>> issues = new LinkedHashMap<>();
    private final Map<String, List<Long>> labels = new LinkedHashMap<>();
    private String webhookSecret;
    private String livePath;
    private String sourceBranch;
    private String targetBranch;
    private long pullRequest;
    private String liveTag;
    private String liveCommit;

    public ForgejoLiveSteps(LiveScmSteps live) {
        this.live = live;
    }

    @Before(value = "@forgejo-live", order = 1)
    public void start() throws Exception {
        Assumptions.assumeTrue("1".equals(System.getenv("KANOP_E2E_FORGEJO")), "KANOP_E2E_FORGEJO=1 not set");
        forgejo = LiveForge.forgejo(url(), required("FORGEJO_ADMIN_TOKEN"), live.jsonMapper());
        relay = live.relay();
    }

    @After(value = "@forgejo-live", order = 20_000)
    public void cleanUp() {
        if (forgejo == null) {
            return;
        }
        hooks.forEach((path, ids) -> ids.forEach(id -> forgejo.call("DELETE", repo(path) + "/hooks/" + id, null)));
        branches.forEach((path, names) -> names.forEach(name ->
                forgejo.call("DELETE", repo(path) + "/branches/" + LiveForge.encode(name), null)));
        tags.forEach((path, names) -> names.forEach(name ->
                forgejo.call("DELETE", repo(path) + "/tags/" + LiveForge.encode(name), null)));
        issues.forEach((path, numbers) -> numbers.forEach(number ->
                forgejo.call("DELETE", repo(path) + "/issues/" + number, null)));
        labels.forEach((path, ids) -> ids.forEach(id -> forgejo.call("DELETE", repo(path) + "/labels/" + id, null)));
        if (relay != null) {
            relay.close();
        }
    }

    @Given("the project {string} has a live Forgejo connection {string}")
    public void connection(String pkey, String name) throws Exception {
        webhookSecret = randomHex(24);
        live.post("/api/v1/projects/" + live.projectId(pkey) + "/scm/connections", live.json(Map.of("type", "FORGEJO",
                "name", name, "baseUrl", url(), "apiCredential", required("FORGEJO_KANOP_TOKEN"),
                "webhookSecret", webhookSecret)), 201);
    }

    @Given("the live Forgejo repository {string} sends its webhooks to the connection {string}")
    public void webhook(String fullPath, String connection) {
        String url = "http://" + env("KANOP_E2E_FORGEJO_HOOK_HOST", DEFAULT_HOOK_HOST) + ":" + relay.port()
                + "/api/v1/scm/webhooks/" + live.connectionId(connection);
        JsonNode created = forgejo.require("POST", repo(fullPath) + "/hooks", Map.of("type", "forgejo",
                "active", true, "events", HOOK_EVENTS,
                "config", Map.of("url", url, "content_type", "json", "secret", webhookSecret)));
        hooks.computeIfAbsent(fullPath, path -> new ArrayList<>()).add(created.path("id").asLong());
    }

    // The commit adds a workflow of its own (runs-on: host, the runner of the compose file), so the CI result
    // is the one of this commit.
    @When("a commit referencing the story {string} with a passing workflow is pushed to a new branch of {string} on Forgejo")
    public void push(String storyName, String fullPath) {
        livePath = fullPath;
        String reference = live.reference(storyName);
        String suffix = randomHex(4);
        targetBranch = "kanop-live/target-" + suffix;
        sourceBranch = "kanop-live/" + reference + "-" + suffix;
        String main = forgejo.require("GET", repo(fullPath), null).path("default_branch").asString();
        forgejo.require("POST", repo(fullPath) + "/branches", Map.of("new_branch_name", targetBranch,
                "old_branch_name", main));
        remember(branches, fullPath, targetBranch);
        remember(branches, fullPath, sourceBranch);
        String workflow = "on: [push]\njobs:\n  check:\n    runs-on: host\n    steps:\n      - run: echo " + suffix + "\n";
        forgejo.require("POST", repo(fullPath) + "/contents", Map.of(
                "branch", targetBranch, "new_branch", sourceBranch,
                "message", reference + " live traceability commit",
                "files", List.of(
                        file("kanop-live/" + suffix + ".txt", "Kanop live test " + suffix + "\n"),
                        file(".forgejo/workflows/kanop-live-" + suffix + ".yml", workflow))));
    }

    @When("a pull request of that branch referencing the story {string} is opened and merged on Forgejo")
    public void merge(String storyName) throws InterruptedException {
        JsonNode created = forgejo.require("POST", repo(livePath) + "/pulls", Map.of("head", sourceBranch,
                "base", targetBranch, "title", live.reference(storyName) + " live pull request"));
        pullRequest = created.path("number").asLong();
        long deadline = System.currentTimeMillis() + 60_000;
        while (true) {
            LiveForge.Answer merged = forgejo.call("POST", repo(livePath) + "/pulls/" + pullRequest + "/merge",
                    Map.of("Do", "merge"));
            if (merged.ok()) {
                return;
            }
            // Forgejo answers 405 while it is still checking mergeability.
            if (System.currentTimeMillis() > deadline) {
                fail("The pull request could not be merged: " + merged.status());
            }
            Thread.sleep(1000);
        }
    }

    @When("a commit referencing the story {string} is pushed to a new branch of {string} on Forgejo")
    public void pushPlain(String storyName, String fullPath) {
        livePath = fullPath;
        String reference = live.reference(storyName);
        String suffix = randomHex(4);
        sourceBranch = "kanop-live/" + reference + "-" + suffix;
        String main = forgejo.require("GET", repo(fullPath), null).path("default_branch").asString();
        remember(branches, fullPath, sourceBranch);
        JsonNode created = forgejo.require("POST", repo(fullPath) + "/contents", Map.of(
                "branch", main, "new_branch", sourceBranch, "message", reference + " live status commit",
                "files", List.of(file("kanop-live/" + suffix + ".txt", "Kanop live test " + suffix + "\n"))));
        liveCommit = created.path("commit").path("sha").asString();
    }

    // What Woodpecker, Jenkins and the like do: POST /repos/{o}/{r}/statuses/{sha}; Forgejo sends no webhook.
    @When("an external CI posts the status {word} {string} for that commit on Forgejo")
    public void postStatus(String state, String context) {
        forgejo.require("POST", repo(livePath) + "/statuses/" + liveCommit, Map.of("state", state,
                "context", context, "target_url", "https://ci.example.test/kanop-live", "description", "Kanop live"));
    }

    @Then("within {int} seconds the story {string} has a COMMIT link")
    public void commitLinked(int seconds, String storyName) throws Exception {
        long deadline = System.currentTimeMillis() + seconds * 1000L;
        while (System.currentTimeMillis() < deadline) {
            if (LiveScmSteps.kinds(live.devLinks(storyName)).contains("COMMIT")) {
                return;
            }
            Thread.sleep(1000);
        }
        fail("No COMMIT link after " + seconds + " s");
    }

    @Then("within {int} seconds the commit link of the story {string} has the CI status {word}")
    public void ciStatus(int seconds, String storyName, String status) throws Exception {
        long deadline = System.currentTimeMillis() + seconds * 1000L;
        Set<String> seen = new LinkedHashSet<>();
        while (System.currentTimeMillis() < deadline) {
            for (JsonNode link : live.devLinks(storyName).values()) {
                if (link.path("kind").asString().equals("COMMIT") && !link.path("ci").isNull()) {
                    String current = link.path("ci").path("status").asString();
                    seen.add(current);
                    if (current.equals(status)) {
                        return;
                    }
                }
            }
            Thread.sleep(1000);
        }
        fail("CI statuses of the commit link after " + seconds + " s: " + seen);
    }

    @Then("the REVIEW link of the story {string} is attributed to {string}")
    public void reviewAuthor(String storyName, String username) throws Exception {
        for (JsonNode link : live.devLinks(storyName).values()) {
            if (link.path("kind").asString().equals("REVIEW")) {
                assertEquals(username, link.path("author").path("username").asString());
                assertEquals(true, link.path("verified").asBoolean());
                return;
            }
        }
        fail("No REVIEW link");
    }

    @Then("within {int} seconds the pull request has a Kanop comment referencing the story {string}")
    public void commented(int seconds, String storyName) throws InterruptedException {
        long deadline = System.currentTimeMillis() + seconds * 1000L;
        while (System.currentTimeMillis() < deadline) {
            JsonNode comments = forgejo.require("GET", repo(livePath) + "/issues/" + pullRequest + "/comments", null);
            for (JsonNode comment : comments.values()) {
                String body = comment.path("body").asString("");
                if (body.startsWith("Linked to Kanop:") && body.contains("[" + live.reference(storyName) + "]")
                        && comment.path("user").path("login").asString().equals("kanop-bot")) {
                    return;
                }
            }
            Thread.sleep(1000);
        }
        fail("No Kanop comment on the pull request after " + seconds + " s");
    }

    @Given("the live Forgejo repository {string} has no branch for the story {string}")
    public void noBranch(String fullPath, String storyName) {
        String name = live.branchName(storyName);
        forgejo.call("DELETE", repo(fullPath) + "/branches/" + LiveForge.encode(name), null);
        remember(branches, fullPath, name);
    }

    @Then("the live Forgejo repository {string} has the branch of the story {string}")
    public void hasBranch(String fullPath, String storyName) {
        JsonNode branch = forgejo.require("GET", repo(fullPath) + "/branches/"
                + LiveForge.encode(live.branchName(storyName)), null);
        assertEquals(live.branchName(storyName), branch.path("name").asString());
    }

    @When("the tag {string} is created on the default branch of {string} on Forgejo")
    public void tag(String name, String fullPath) {
        livePath = fullPath;
        liveTag = name;
        forgejo.call("DELETE", repo(fullPath) + "/tags/" + LiveForge.encode(name), null);
        remember(tags, fullPath, name);
        String main = forgejo.require("GET", repo(fullPath), null).path("default_branch").asString();
        forgejo.require("POST", repo(fullPath) + "/tags", Map.of("tag_name", name, "target", main,
                "message", "Kanop live tag"));
    }

    @When("that tag is deleted on Forgejo")
    public void deleteTag() {
        forgejo.require("DELETE", repo(livePath) + "/tags/" + LiveForge.encode(liveTag), null);
    }

    @Then("within {int} seconds the project {string} lists {int} release tags")
    public void releaseTags(int seconds, String pkey, int count) throws Exception {
        long deadline = System.currentTimeMillis() + seconds * 1000L;
        int seen = -1;
        while (System.currentTimeMillis() < deadline) {
            JsonNode listed = live.get("/api/v1/projects/" + live.projectId(pkey) + "/scm/release-tags");
            seen = listed.size();
            if (seen == count) {
                return;
            }
            Thread.sleep(1000);
        }
        fail("Release tags after " + seconds + " s: " + seen);
    }

    // Forgejo takes label ids on an issue: the names are found or created in the repository (created ones are
    // deleted afterwards), plus a label of this run so that the listing finds this issue only.
    @Given("a Forgejo issue {string} labelled {string} exists in {string}")
    public void issue(String title, String names, String fullPath) {
        String liveLabel = "kanop-live-" + randomHex(4);
        JsonNode existing = forgejo.require("GET", repo(fullPath) + "/labels?limit=50", null);
        List<Long> ids = new ArrayList<>();
        for (String name : (names + "," + liveLabel).split(",")) {
            long id = -1;
            for (JsonNode label : existing.values()) {
                if (label.path("name").asString().equals(name)) {
                    id = label.path("id").asLong();
                }
            }
            if (id < 0) {
                id = forgejo.require("POST", repo(fullPath) + "/labels", Map.of("name", name, "color", "#7f8c8d"))
                        .path("id").asLong();
                labels.computeIfAbsent(fullPath, path -> new ArrayList<>()).add(id);
            }
            ids.add(id);
        }
        JsonNode created = forgejo.require("POST", repo(fullPath) + "/issues", Map.of("title", title,
                "body", "Created by the Kanop live test", "labels", ids));
        long number = created.path("number").asLong();
        issues.computeIfAbsent(fullPath, path -> new ArrayList<>()).add(number);
        live.liveIssue(number, liveLabel);
    }

    @Then("no listed issue is a pull request of {string} on Forgejo")
    public void noPullRequestListed(String fullPath) throws Exception {
        Set<Long> pulls = new LinkedHashSet<>();
        for (JsonNode pull : forgejo.require("GET", repo(fullPath) + "/pulls?state=all&limit=50", null).values()) {
            pulls.add(pull.path("number").asLong());
        }
        Assumptions.assumeFalse(pulls.isEmpty(), "the repository has no pull request");
        for (JsonNode item : live.lastResponse().path("items").values()) {
            assertFalse(pulls.contains(item.path("number").asLong()), () -> "pull request listed: " + item);
        }
    }

    private static Map<String, String> file(String path, String content) {
        return Map.of("operation", "create", "path", path,
                "content", Base64.getEncoder().encodeToString(content.getBytes(StandardCharsets.UTF_8)));
    }

    private static void remember(Map<String, Set<String>> names, String fullPath, String name) {
        names.computeIfAbsent(fullPath, path -> new LinkedHashSet<>()).add(name);
    }

    private static String repo(String fullPath) {
        return "/repos/" + fullPath;
    }

    private static String url() {
        return env("KANOP_E2E_FORGEJO_URL", DEFAULT_URL);
    }
}
