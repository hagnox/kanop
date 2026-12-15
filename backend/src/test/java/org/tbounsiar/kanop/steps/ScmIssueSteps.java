// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.stream.LongStream;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.dto.ImportIssuesRequest;
import org.tbounsiar.kanop.api.dto.IssueImportResultDto;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ScmConnectionRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.IssueImportService;
import org.tbounsiar.kanop.api.service.IssueImporter;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.RunAs;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.scm.ForgeIssue;
import org.tbounsiar.kanop.scm.ScmSecretCipher;
import org.tbounsiar.kanop.support.ForgeStub;
import tools.jackson.databind.json.JsonMapper;

@RequiredArgsConstructor
public class ScmIssueSteps {

    private final ForgeStub forgeStub;
    private final JsonMapper jsonMapper;
    private final ApiSteps apiSteps;
    private final Context context;
    private final ScmConnectionRepository connectionRepository;
    private final ScmRepositoryRepository repositoryRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final IssueImportService importService;
    private final IssueImporter importer;
    private final ScmSecretCipher cipher;

    private CompletableFuture<List<IssueImportResultDto>> running;
    private final List<IssueImportResultDto> results = new ArrayList<>();

    // A background import still waiting for the forge would write into the next scenario's tables.
    @After
    public void awaitRunningImport() throws Exception {
        if (running != null) {
            running.get(30, TimeUnit.SECONDS);
            running = null;
        }
    }

    @Given("the connection {string} has the API credential {string}")
    public void apiCredential(String name, String credential) {
        ScmConnection connection = connectionRepository.findAll().stream()
                .filter(candidate -> candidate.getName().equals(name)).findFirst().orElseThrow();
        connection.setApiCredentialEnc(cipher.encrypt(credential));
        connectionRepository.save(connection);
    }

    @Given("the forge answers {int} to {word} {string} after {int} ms with")
    public void delayedAnswer(int status, String method, String path, int delay, String body) {
        forgeStub.answer(method, path, status, body.replace("{forge}", forgeStub.baseUrl()), Map.of(), delay);
    }

    @Given("the forge answers 200 to GET {string} with {int} GitHub issues of {int} characters each")
    public void bigPage(String path, int count, int bodyLength) {
        List<Map<String, Object>> issues = new ArrayList<>();
        for (int number = count; number >= 1; number--) {
            issues.add(issue(number, "Issue " + number, "b".repeat(bodyLength), List.of(), "octo-org/backend"));
        }
        forgeStub.answer("GET", path, 200, jsonMapper.writeValueAsString(issues));
    }

    @When("the client imports the issues {long} to {long} of the repository {string} in the project {string}")
    public void importRange(long first, long last, String repository, String pkey) throws Exception {
        String numbers = LongStream.rangeClosed(first, last).mapToObj(Long::toString).collect(Collectors.joining(","));
        apiSteps.callWithBody("POST", "/api/v1/projects/{project:" + pkey + "}/scm/repositories/{repository:"
                + repository + "}/issues/import", "{\"numbers\": [" + numbers + "]}");
    }

    // Texts too long to write in a feature: title "T...", body "b...", labels "label-NN" (the first one "L...").
    @Given("the forge has the GitHub issue {int} of {string} with a title of {int} characters, a body of {int} "
            + "characters and {int} labels, the first of {int} characters")
    public void longGitHubIssue(int number, String repository, int titleLength, int bodyLength, int labelCount,
                                int firstLabelLength) {
        List<String> labels = new ArrayList<>();
        for (int index = 1; index <= labelCount; index++) {
            labels.add(index == 1 ? "L".repeat(firstLabelLength) : "label-%02d".formatted(index));
        }
        forgeStub.answer("GET", "/api/v3/repos/" + repository + "/issues/" + number, 200, jsonMapper.writeValueAsString(
                issue(number, "T".repeat(titleLength), "b".repeat(bodyLength), labels, repository)));
    }

    @Given("an import of the issue {long} of {string} in the project {string} by {string} is running")
    public void runningImport(long number, String repository, String pkey, String username) throws Exception {
        Long projectId = projectId(pkey);
        Long repositoryId = repositoryId(repository);
        User user = user(username);
        running = CompletableFuture.supplyAsync(() -> RunAs.call(KanopPrincipal.external(user),
                () -> importService.importIssues(projectId, repositoryId, new ImportIssuesRequest(List.of(number)))));
        String path = "/api/v3/repos/" + repository + "/issues/" + number;
        long deadline = System.currentTimeMillis() + 10_000;
        while (forgeStub.received("GET", path).isEmpty() && System.currentTimeMillis() < deadline) {
            Thread.sleep(20);
        }
        assertFalse(forgeStub.received("GET", path).isEmpty(), "the import did not reach the forge");
    }

    @Then("the running import ends with the issue {long} {word}")
    public void runningImportResult(long number, String status) throws Exception {
        List<IssueImportResultDto> outcome = running.get(30, TimeUnit.SECONDS);
        running = null;
        assertEquals(List.of(number + ":" + status),
                outcome.stream().map(result -> result.number() + ":" + result.status()).toList());
    }

    @When("{string} imports the issue {long} of {string} in the project {string} twice at the same time")
    public void concurrentImports(String username, long number, String repository, String pkey) throws Exception {
        Long projectId = projectId(pkey);
        Long repositoryId = repositoryId(repository);
        User user = user(username);
        ForgeIssue issue = new ForgeIssue("9" + number, number, "Concurrent issue", "Body", ForgeIssue.IssueState.OPEN,
                List.of(), "octocat", null, null, Instant.now(), Instant.now());
        CountDownLatch start = new CountDownLatch(1);
        List<CompletableFuture<IssueImportResultDto>> both = new ArrayList<>();
        for (int index = 0; index < 2; index++) {
            both.add(CompletableFuture.supplyAsync(() -> {
                try {
                    start.await();
                } catch (InterruptedException exception) {
                    Thread.currentThread().interrupt();
                }
                return RunAs.call(KanopPrincipal.external(user),
                        () -> importer.importIssue(projectId, repositoryId, issue));
            }));
        }
        start.countDown();
        results.clear();
        for (CompletableFuture<IssueImportResultDto> future : both) {
            results.add(future.get(30, TimeUnit.SECONDS));
        }
    }

    @Then("one import is IMPORTED and the other SKIPPED with the same story")
    public void oneImportedOneSkipped() {
        List<String> statuses = results.stream().map(result -> result.status().name()).sorted().toList();
        assertEquals(List.of("IMPORTED", "SKIPPED"), statuses);
        assertEquals(results.get(0).story().id(), results.get(1).story().id());
    }

    @When("{string} imports the issue {long} of {string} in the project {string} after the repository was unlinked")
    public void importAfterUnlink(String username, long number, String repository, String pkey) {
        Long projectId = projectId(pkey);
        Long repositoryId = repositoryId(repository);
        repositoryRepository.deleteById(repositoryId);
        ForgeIssue issue = new ForgeIssue("9" + number, number, "Late issue", null, ForgeIssue.IssueState.OPEN,
                List.of(), "octocat", null, null, Instant.now(), Instant.now());
        results.clear();
        results.add(RunAs.call(KanopPrincipal.external(user(username)),
                () -> importer.importIssue(projectId, repositoryId, issue)));
    }

    @Then("the import of the issue is FAILED with {string}")
    public void importFailed(String code) {
        assertEquals(1, results.size());
        assertEquals("FAILED", results.getFirst().status().name());
        assertEquals(code, results.getFirst().code());
    }

    @Then("the response body matches with the forge address")
    public void bodyMatches(String expected) throws Exception {
        context.getResult().andExpect(content().json(expected.replace("{forge}", forgeStub.baseUrl())));
    }

    @Then("the response field {string} is the forge address {string}")
    public void forgeAddress(String path, String suffix) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(forgeStub.baseUrl() + suffix));
    }

    private Map<String, Object> issue(int number, String title, String body, List<String> labels, String repository) {
        Map<String, Object> issue = new LinkedHashMap<>();
        issue.put("id", 9000 + number);
        issue.put("number", number);
        issue.put("title", title);
        issue.put("body", body);
        issue.put("state", "open");
        issue.put("labels", labels.stream().map(name -> Map.of("name", name)).toList());
        issue.put("user", Map.of("login", "octocat", "id", 501));
        issue.put("html_url", forgeStub.baseUrl() + "/" + repository + "/issues/" + number);
        issue.put("created_at", "2026-11-01T10:00:00Z");
        return issue;
    }

    private Long projectId(String pkey) {
        return projectRepository.findByPkey(pkey).orElseThrow().getId();
    }

    private Long repositoryId(String fullPath) {
        return Long.valueOf(apiSteps.resolve("{repository:" + fullPath + "}"));
    }

    private User user(String username) {
        return userRepository.findByUsername(username).orElseThrow();
    }
}
