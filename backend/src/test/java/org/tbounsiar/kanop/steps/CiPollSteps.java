// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.junit.jupiter.api.Assertions.assertEquals;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.service.CiStatusPoller;
import org.tbounsiar.kanop.support.ForgeStub;
import org.tbounsiar.kanop.support.TestClock;
import tools.jackson.databind.json.JsonMapper;

@RequiredArgsConstructor
public class CiPollSteps {

    private final CiStatusPoller poller;
    private final TestClock clock;
    private final JdbcTemplate jdbc;
    private final ForgeStub forgeStub;
    private final JsonMapper jsonMapper;
    private final ScmSteps scmSteps;

    @Before
    public void forgetFailures() {
        poller.forgetConnectionFailures();
    }

    @Given("the clock is at {string}")
    public void clockAt(String instant) {
        clock.set(Instant.parse(instant));
    }

    // Commits of the task "Login API" (message "KAN-T1 ..."), pushed to main of kanop-test/backend.
    @When("Forgejo pushes the commits {string} dated {string} to the connection {string}")
    public void push(String ids, String date, String connection) throws Exception {
        List<Map<String, Object>> commits = new ArrayList<>();
        for (String id : ids.split(",")) {
            Map<String, Object> commit = new LinkedHashMap<>();
            commit.put("id", id.trim());
            commit.put("message", "KAN-T1 polled commit");
            commit.put("url", "https://forge.example.test/kanop-test/backend/commit/1");
            commit.put("author", Map.of("name", "Tom Member", "email", "tm@example.org"));
            commit.put("timestamp", date);
            commits.add(commit);
        }
        String body = jsonMapper.writeValueAsString(Map.of("ref", "refs/heads/main",
                "before", "1111111111111111111111111111111111111111",
                "after", "2222222222222222222222222222222222222222",
                "repository", Map.of("full_name", "kanop-test/backend",
                        "html_url", "https://forge.example.test/kanop-test/backend"),
                "sender", Map.of("id", 7, "login", "tm-fj"), "commits", commits));
        scmSteps.giteaBody("Forgejo", "push", connection, body);
        scmSteps.processed();
    }

    @Given("the development links were created on {string}")
    public void linksCreated(String instant) {
        Timestamp time = Timestamp.from(Instant.parse(instant));
        jdbc.update("update dev_link set created_at = ?, updated_at = ?", time, time);
    }

    @When("the CI status poller runs")
    public void run() {
        poller.runOnce();
    }

    @Then("{int} commits are known to the CI status poller")
    public void known(int expected) {
        assertEquals(expected, jdbc.queryForObject("select count(*) from scm_ci_poll", Integer.class));
    }

    @Then("the CI status poller has given up the commit {string}")
    public void givenUp(String sha) {
        assertEquals(Boolean.TRUE, jdbc.queryForObject("select finished from scm_ci_poll where sha = ?",
                Boolean.class, sha));
    }

    @Then("the CI status poller reads the commit {string} next at {string}")
    public void nextRead(String sha, String instant) {
        assertEquals(Instant.parse(instant), jdbc.queryForObject("select next_poll_at from scm_ci_poll where sha = ?",
                Timestamp.class, sha).toInstant());
    }

    @Then("the forge received {int} commit status requests")
    public void statusRequests(int expected) {
        assertEquals(expected, forgeStub.received().stream()
                .filter(request -> request.method().equals("GET") && request.rawPath().endsWith("/status")).count());
    }
}
