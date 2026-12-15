// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import lombok.RequiredArgsConstructor;
import org.skyscreamer.jsonassert.JSONAssert;
import org.skyscreamer.jsonassert.JSONCompareMode;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.tbounsiar.kanop.api.model.ProjectScmSettings;
import org.tbounsiar.kanop.api.model.ScmAccount;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ProjectScmSettingsRepository;
import org.tbounsiar.kanop.api.repository.ScmAccountRepository;
import org.tbounsiar.kanop.api.repository.ScmConnectionRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.common.AesGcmSecrets;
import org.tbounsiar.kanop.config.security.Signatures;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.scm.ScmDeliveryWorker;
import org.tbounsiar.kanop.scm.ScmSecretCipher;
import org.tbounsiar.kanop.support.BitbucketDeliveries;
import org.tbounsiar.kanop.support.ForgeStub;
import org.tbounsiar.kanop.support.GitHubDeliveries;
import org.tbounsiar.kanop.support.GiteaDeliveries;
import org.tbounsiar.kanop.support.TestClock;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Forge connections, recorded webhook payloads (src/test/resources/scm/) signed here with the
 * connection's test secret, and checks on the development links written by the delivery worker.
 */
@RequiredArgsConstructor
public class ScmSteps {

    private static final long UNKNOWN_CONNECTION = 999_999L;

    private final Context context;
    private final ApiSteps apiSteps;
    private final ForgeStub forgeStub;
    private final ScmSecretCipher cipher;
    private final ScmConnectionRepository connectionRepository;
    private final ScmRepositoryRepository repositoryRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final ScmAccountRepository accountRepository;
    private final ProjectScmSettingsRepository settingsRepository;
    private final JdbcTemplate jdbc;
    private final ScmDeliveryWorker deliveryWorker;
    private final TestClock clock;

    private final Map<String, String> secrets = new HashMap<>();
    private AesGcmSecrets savedSecrets;

    @Before
    public void resetStub() {
        forgeStub.reset();
    }

    // A delivery still processed when the next scenario truncates the tables would fail on missing rows.
    @After
    public void drainDeliveries() throws InterruptedException {
        long deadline = System.currentTimeMillis() + 15_000;
        while (openDeliveries() > 0 && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
        }
    }

    @After
    public void restoreKey() {
        if (savedSecrets != null) {
            ReflectionTestUtils.setField(cipher, "secrets", savedSecrets);
            savedSecrets = null;
        }
    }

    @Given("the SCM encryption key is not configured")
    public void keyMissing() {
        savedSecrets = (AesGcmSecrets) ReflectionTestUtils.getField(cipher, "secrets");
        ReflectionTestUtils.setField(cipher, "secrets", null);
    }

    @Given("the project {string} has a {word} connection {string} with the webhook secret {string}")
    public void connection(String pkey, String type, String name, String secret) {
        ScmConnection connection = new ScmConnection();
        connection.setProject(projectRepository.findByPkey(pkey).orElseThrow());
        connection.setType(ScmType.valueOf(type));
        connection.setName(name);
        connection.setBaseUrl(forgeStub.baseUrl());
        connection.setWebhookSecretEnc(cipher.encrypt(secret));
        connectionRepository.save(connection);
        secrets.put(name, secret);
    }

    @Given("{string} has the {word} account {string} with id {string} on the connection {string}")
    public void forgeAccount(String username, String type, String login, String externalId, String connectionName) {
        saveAccount(username, login, externalId, connectionName, null);
    }

    @Given("{string} has the {word} account {string} with id {string} on the connection {string} confirmed by {string}")
    public void confirmedForgeAccount(String username, String type, String login, String externalId,
                                      String connectionName, String confirmer) {
        saveAccount(username, login, externalId, connectionName, confirmer);
    }

    private void saveAccount(String username, String login, String externalId, String connectionName,
                             String confirmer) {
        ScmAccount account = new ScmAccount();
        account.setConnection(connection(connectionName));
        account.setUser(userRepository.findByUsername(username).orElseThrow());
        account.setLogin(login);
        account.setExternalId(externalId);
        if (confirmer != null) {
            account.setConfirmedBy(userRepository.findByUsername(confirmer).orElseThrow());
            account.setConfirmedAt(Instant.now());
        }
        accountRepository.save(account);
    }

    @Given("the repository {string} is linked to the connection {string}")
    public void linkedRepository(String fullPath, String connectionName) {
        ScmRepository repository = new ScmRepository();
        repository.setConnection(connection(connectionName));
        repository.setFullPath(fullPath);
        repositoryRepository.save(repository);
    }

    @Given("the repository {string} is linked to the connection {string} with default branch {string}")
    public void linkedRepositoryWithBranch(String fullPath, String connectionName, String defaultBranch) {
        ScmRepository repository = new ScmRepository();
        repository.setConnection(connection(connectionName));
        repository.setFullPath(fullPath);
        repository.setDefaultBranch(defaultBranch);
        repository.setWebUrl("https://forge.example.test/" + fullPath);
        repositoryRepository.save(repository);
    }

    @Given("the forge rules {string} are on in the project {string}")
    public void forgeRules(String rules, String pkey) {
        Long projectId = projectRepository.findByPkey(pkey).orElseThrow().getId();
        ProjectScmSettings settings = settingsRepository.findByProjectId(projectId).orElseGet(() -> {
            ProjectScmSettings created = new ProjectScmSettings();
            created.setProjectId(projectId);
            return created;
        });
        for (String rule : rules.split(",")) {
            switch (rule.strip()) {
                case "startStoryOnBranch" -> settings.setStartStoryOnBranch(true);
                case "closeTasksOnMerge" -> settings.setCloseTasksOnMerge(true);
                case "closeTaskOnClosingCommit" -> settings.setCloseTaskOnClosingCommit(true);
                case "closeStoryOnMerge" -> settings.setCloseStoryOnMerge(true);
                default -> fail("Unknown forge rule " + rule);
            }
        }
        settingsRepository.save(settings);
    }

    @Given("the forge answers {int} to {word} {string} with")
    public void forgeAnswers(int status, String method, String path, String body) {
        forgeStub.answer(method, path, status, body.replace("{forge}", forgeStub.baseUrl()));
    }

    @Given("the forge answers {int} to {word} {string} with the header {string} {string} and")
    public void forgeAnswersWithHeader(int status, String method, String path, String header, String value,
                                       String body) {
        forgeStub.answer(method, path, status, body.replace("{forge}", forgeStub.baseUrl()), Map.of(header, value));
    }

    @Given("the forge answers {int} to {word} {string}")
    public void forgeAnswersEmpty(int status, String method, String path) {
        forgeStub.answer(method, path, status, "{}");
    }

    @Given("the forge answers {int} to GET {string} with {int} files under {string}")
    public void forgeAnswersFiles(int status, String path, int count, String folder) {
        String files = IntStream.rangeClosed(1, count)
                .mapToObj(i -> "{\"filename\": \"" + folder + "/File" + i + ".java\", \"status\": \"modified\"}")
                .collect(Collectors.joining(",", "[", "]"));
        forgeStub.answer("GET", path, status, files);
    }

    @Then("the forge received the header {string} with value {string}")
    public void forgeHeader(String name, String value) {
        assertEquals(value, forgeStub.lastHeader(name));
    }

    @Then("the forge received {int} {word} {string}")
    public void forgeReceivedCount(int count, String method, String path) {
        assertEquals(count, forgeStub.received(method, path).size());
    }

    @Then("the forge received {word} {string} with the body")
    public void forgeReceivedBody(String method, String path, String body) throws Exception {
        List<ForgeStub.Received> requests = forgeStub.received(method, path);
        assertEquals(1, requests.size(), () -> method + " " + path + " received " + requests.size() + " times");
        JSONAssert.assertEquals(apiSteps.resolve(body), requests.getFirst().body(), JSONCompareMode.LENIENT);
    }

    // The review comment is posted by the worker after the delivery is marked done.
    @Then("the forge receives {word} {string} with the body")
    public void forgeReceivesBody(String method, String path, String body) throws Exception {
        long deadline = System.currentTimeMillis() + 10_000;
        while (forgeStub.received(method, path).isEmpty() && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
        }
        forgeReceivedBody(method, path, body);
    }

    // Issue states are sent after the commit, on a background thread.
    @Then("the forge receives {int} {word} {string}, the last with the body")
    public void forgeReceivesLast(int count, String method, String path, String body) throws Exception {
        long deadline = System.currentTimeMillis() + 10_000;
        while (forgeStub.received(method, path).size() < count && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
        }
        List<ForgeStub.Received> requests = forgeStub.received(method, path);
        assertEquals(count, requests.size(), () -> method + " " + path + " received " + requests.size() + " times");
        JSONAssert.assertEquals(apiSteps.resolve(body), requests.getLast().body(), JSONCompareMode.LENIENT);
    }

    @Then("the forge received POST {string} with a body containing {string}")
    public void forgeReceivedContaining(String path, String text) {
        String body = singlePostBody(path);
        assertTrue(body.contains(apiSteps.resolve(text)), () -> body);
    }

    @Then("the forge received POST {string} with a body not containing {string}")
    public void forgeReceivedNotContaining(String path, String text) {
        String body = singlePostBody(path);
        assertFalse(body.contains(apiSteps.resolve(text)), () -> body);
    }

    private String singlePostBody(String path) {
        List<ForgeStub.Received> requests = forgeStub.received("POST", path);
        assertEquals(1, requests.size(), () -> "POST " + path + " received " + requests.size() + " times");
        return requests.getFirst().body();
    }

    @When("GitHub sends the {string} event {string} to the connection {string} as delivery {string}")
    public void gitHubFile(String event, String file, String connectionName, String delivery) throws Exception {
        gitHub(event, payload("github/" + file), connectionName, delivery, secrets.get(connectionName));
    }

    @When("GitHub sends the {string} event {string} to the connection {string} as delivery {string} signed with {string}")
    public void gitHubFileSignedWith(String event, String file, String connectionName, String delivery, String secret)
            throws Exception {
        gitHub(event, payload("github/" + file), connectionName, delivery, secret);
    }

    @When("GitHub sends the {string} event to the connection {string} as delivery {string} with the body")
    public void gitHubBody(String event, String connectionName, String delivery, String body) throws Exception {
        gitHub(event, body.getBytes(StandardCharsets.UTF_8), connectionName, delivery, secrets.get(connectionName));
    }

    @When("GitHub sends the merged pull request {long} into {string} to the connection {string} as delivery {string}")
    public void gitHubMergedPullRequest(long number, String target, String connectionName, String delivery)
            throws Exception {
        String repository = jdbc.queryForObject("""
                select r.full_path from scm_repository r join scm_connection c on c.id = r.connection_id
                where c.name = ? order by r.id limit 1""", String.class, connectionName);
        String web = "https://github.com/" + repository;
        gitHubBody("pull_request", connectionName, delivery, """
                {"action": "closed", "number": %d,
                 "pull_request": {"number": %d, "state": "closed", "merged": true, "title": "Change %d",
                  "html_url": "%s/pull/%d", "updated_at": "2026-11-10T12:00:00Z",
                  "user": {"login": "dev", "id": 1}, "head": {"ref": "work"}, "base": {"ref": "%s"}},
                 "repository": {"full_name": "%s", "html_url": "%s"}, "sender": {"login": "dev", "id": 1}}
                """.formatted(number, number, number, web, number, target, repository, web));
    }

    // One push per tag, in the order given, each a new delivery.
    @When("GitHub pushes the tags {string} of {string} to the connection {string}")
    public void gitHubTags(String tags, String fullPath, String connectionName) throws Exception {
        for (String tag : tags.split(",")) {
            String body = "{\"ref\": \"refs/tags/" + tag.strip() + "\", \"after\": "
                    + "\"a1b2c3d4e5f60718293a4b5c6d7e8f9012345678\", \"created\": true, \"deleted\": false, "
                    + "\"commits\": [], \"repository\": {\"full_name\": \"" + fullPath + "\"}}";
            gitHub("push", body.getBytes(StandardCharsets.UTF_8), connectionName, UUID.randomUUID().toString(),
                    secrets.get(connectionName));
            context.getResult().andExpect(status().isAccepted());
        }
    }

    @When("GitHub sends the {string} event {string} without signature to the connection {string}")
    public void gitHubUnsigned(String event, String file, String connectionName) throws Exception {
        send(connectionId(connectionName), payload("github/" + file), Map.of("X-GitHub-Event", event,
                "X-GitHub-Delivery", UUID.randomUUID().toString()));
    }

    @When("GitHub sends the {string} event {string} to an unknown connection")
    public void gitHubUnknown(String event, String file) throws Exception {
        byte[] body = payload("github/" + file);
        send(UNKNOWN_CONNECTION, body,
                GitHubDeliveries.headers(event, UUID.randomUUID().toString(), body, "any-secret-value-123"));
    }

    @When("GitHub sends a signed body of {int} bytes to the connection {string}")
    public void gitHubLarge(int size, String connectionName) throws Exception {
        byte[] body = ("{\"zen\": \"" + "x".repeat(Math.max(0, size - 11)) + "\"}").getBytes(StandardCharsets.UTF_8);
        gitHub("ping", body, connectionName, UUID.randomUUID().toString(), secrets.get(connectionName));
    }

    // forge: Gitea, Forgejo or Bitbucket; file under src/test/resources/scm/.
    @When("{word} sends the {string} event {string} to the connection {string}")
    public void giteaFile(String forge, String event, String file, String connectionName) throws Exception {
        forge(forge, event, payload(file), connectionName, secrets.get(connectionName));
    }

    @When("{word} sends the {string} event {string} to the connection {string} signed with {string}")
    public void giteaFileSignedWith(String forge, String event, String file, String connectionName, String secret)
            throws Exception {
        forge(forge, event, payload(file), connectionName, secret);
    }

    @When("{word} sends the {string} event to the connection {string} with the body")
    public void giteaBody(String forge, String event, String connectionName, String body) throws Exception {
        forge(forge, event, body.getBytes(StandardCharsets.UTF_8), connectionName, secrets.get(connectionName));
    }

    // forge: GitHub, GitLab (signing token), Gitea or Forgejo; file under src/test/resources/scm/.
    @When("{word} sends the issue event {string} to the connection {string}")
    public void issueEventFile(String forge, String file, String connectionName) throws Exception {
        issueEvent(forge, payload(file), connectionName);
    }

    @When("{word} sends the issue event to the connection {string} with the body")
    public void issueEventBody(String forge, String connectionName, String body) throws Exception {
        issueEvent(forge, body.getBytes(StandardCharsets.UTF_8), connectionName);
    }

    private void issueEvent(String forge, byte[] body, String connectionName) throws Exception {
        String delivery = UUID.randomUUID().toString();
        switch (forge) {
            case "GitHub" -> gitHub("issues", body, connectionName, delivery, secrets.get(connectionName));
            case "GitLab" -> gitLabSigned(body, connectionName, delivery, 0);
            default -> forge(forge, "issues", body, connectionName, secrets.get(connectionName));
        }
    }

    private void forge(String forge, String event, byte[] body, String connectionName, String secret)
            throws Exception {
        String delivery = UUID.randomUUID().toString();
        send(connectionId(connectionName), body, forge.equals("Bitbucket")
                ? BitbucketDeliveries.headers(event, "{" + delivery + "}", body, secret)
                : GiteaDeliveries.headers(forge, event, delivery, body, secret));
    }

    @When("GitLab sends {string} to the connection {string} as delivery {string} signed with its signing token")
    public void gitLabSigned(String file, String connectionName, String delivery) throws Exception {
        gitLabSignedAgo(file, connectionName, delivery, 0);
    }

    @When("GitLab sends {string} to the connection {string} as delivery {string} signed with its signing token {long} seconds ago")
    public void gitLabSignedAgo(String file, String connectionName, String delivery, long age) throws Exception {
        gitLabSigned(payload("gitlab/" + file), connectionName, delivery, age);
    }

    @When("GitLab sends to the connection {string} as delivery {string} signed with its signing token the body")
    public void gitLabSignedBody(String connectionName, String delivery, String body) throws Exception {
        gitLabSigned(body.getBytes(StandardCharsets.UTF_8), connectionName, delivery, 0);
    }

    private void gitLabSigned(byte[] body, String connectionName, String delivery, long age) throws Exception {
        String secret = secrets.get(connectionName);
        String timestamp = String.valueOf(Instant.now().getEpochSecond() - age);
        byte[] key = Base64.getDecoder().decode(secret.substring("whsec_".length()));
        byte[] mac = Signatures.hmac("HmacSHA256", key,
                (delivery + "." + timestamp + ".").getBytes(StandardCharsets.UTF_8), body);
        send(connectionId(connectionName), body, Map.of("X-Gitlab-Event", "System Hook", "webhook-id", delivery,
                "webhook-timestamp", timestamp, "webhook-signature", "v1," + Base64.getEncoder().encodeToString(mac)));
    }

    @When("GitLab sends {string} to the connection {string} as delivery {string} with the secret token {string}")
    public void gitLabToken(String file, String connectionName, String delivery, String token) throws Exception {
        send(connectionId(connectionName), payload("gitlab/" + file), Map.of("X-Gitlab-Token", token,
                "Idempotency-Key", delivery));
    }

    @When("the forge deliveries are processed")
    public void processed() throws InterruptedException {
        drainDeliveries();
        if (openDeliveries() > 0) {
            fail("Forge deliveries still pending after 15 s");
        }
    }

    private int openDeliveries() {
        Integer open = jdbc.queryForObject("select count(*) from scm_delivery where status in ('PENDING', 'RUNNING')",
                Integer.class);
        return open == null ? 0 : open;
    }

    @Then("the response field {string} is the webhook URL of the connection {string}")
    public void webhookUrl(String path, String connectionName) throws Exception {
        context.getResult().andExpect(jsonPath(path).value(
                "http://localhost:8080/api/v1/scm/webhooks/" + connectionId(connectionName)));
    }

    @Then("{int} CI statuses are stored")
    public void ciStatuses(int expected) {
        assertEquals(expected, jdbc.queryForObject("select count(*) from scm_ci_status", Integer.class));
    }

    @Then("the connection {string} has {int} deliveries")
    public void deliveries(String connectionName, int count) {
        assertEquals(count, jdbc.queryForObject("select count(*) from scm_delivery where connection_id = ?",
                Integer.class, connectionId(connectionName)));
    }

    @When("the forge delivery purge runs")
    public void purge() {
        deliveryWorker.purge(clock.instant());
    }

    // The worker gives up on a delivery after three failed attempts; this stands for that end state.
    @Given("the delivery of the connection {string} has FAILED with its payload")
    public void failedDelivery(String connectionName) throws InterruptedException {
        drainDeliveries();
        jdbc.update("update scm_delivery set status = 'FAILED', payload = '{}', last_error = 'IllegalStateException' "
                + "where connection_id = ?", connectionId(connectionName));
    }

    @Then("no delivery of the connection {string} keeps a payload")
    public void noPayload(String connectionName) {
        assertEquals(0, jdbc.queryForObject("select count(*) from scm_delivery where connection_id = ? "
                + "and (payload is not null or last_error is not null)", Integer.class, connectionId(connectionName)));
    }

    @Then("every delivery of the connection {string} is DONE without payload")
    public void deliveriesDone(String connectionName) {
        List<Map<String, Object>> rows = jdbc.queryForList(
                "select status, payload from scm_delivery where connection_id = ?", connectionId(connectionName));
        assertFalse(rows.isEmpty());
        rows.forEach(row -> {
            assertEquals("DONE", row.get("status"));
            assertNull(row.get("payload"));
        });
    }

    @Then("the {word} {string} has {int} dev links")
    public void linkCount(String target, String name, int count) {
        assertEquals(count, jdbc.queryForObject("select count(*) from dev_link where " + column(target) + " = ?",
                Integer.class, targetId(target, name)));
    }

    @Then("the {word} {string} has the {word} link {string} with state {word}")
    public void linkState(String target, String name, String kind, String key, String state) {
        assertEquals(state, link(target, name, kind, key).get("state"));
    }

    @Then("the {word} {string} has the {word} link {string} by the user {string}")
    public void linkByUser(String target, String name, String kind, String key, String username) {
        Object authorId = link(target, name, kind, key).get("author_user_id");
        assertEquals(apiSteps.resolve("{user:" + username + "}"), String.valueOf(authorId));
    }

    @Then("the {word} {string} has the {word} link {string} by the unmatched author {string}")
    public void linkByText(String target, String name, String kind, String key, String authorName) {
        Map<String, Object> link = link(target, name, kind, key);
        assertNull(link.get("author_user_id"));
        assertEquals(authorName, link.get("author_name"));
    }

    @Then("the {word} {string} has the {word} link {string} without a matched author")
    public void linkWithoutAuthor(String target, String name, String kind, String key) {
        List<Map<String, Object>> rows = jdbc.queryForList("select author_user_id from dev_link where "
                + column(target) + " = ? and kind = ? and external_key = ?", targetId(target, name), kind, key);
        assertFalse(rows.isEmpty(), "no link");
        rows.forEach(row -> assertNull(row.get("author_user_id")));
    }

    @Then("the connection {string} has no stored secret")
    public void noStoredSecret(String connectionName) {
        Map<String, Object> row = jdbc.queryForMap(
                "select api_credential_enc, webhook_secret_enc from scm_connection where name = ?", connectionName);
        row.values().forEach(value -> assertNull(value));
    }

    @Then("the stored secrets of the connection {string} are encrypted")
    public void encrypted(String connectionName) {
        Map<String, Object> row = jdbc.queryForMap(
                "select api_credential_enc, webhook_secret_enc from scm_connection where name = ?", connectionName);
        row.values().stream().filter(value -> value != null).forEach(value ->
                assertTrue(String.valueOf(value).startsWith("v1:"), "not encrypted"));
    }

    @Then("the stored secrets of the connection {string} do not contain {string}")
    public void noPlainSecret(String connectionName, String secret) {
        Map<String, Object> row = jdbc.queryForMap(
                "select api_credential_enc, webhook_secret_enc from scm_connection where name = ?", connectionName);
        row.values().forEach(value -> assertFalse(String.valueOf(value).contains(secret)));
    }

    @Then("the connection {string} decrypts its webhook secret to {string}")
    public void decrypts(String connectionName, String secret) {
        assertEquals(secret, cipher.decrypt(connection(connectionName).getWebhookSecretEnc()));
    }

    private Map<String, Object> link(String target, String name, String kind, String key) {
        List<Map<String, Object>> rows = jdbc.queryForList("select * from dev_link where " + column(target)
                + " = ? and kind = ? and external_key = ?", targetId(target, name), kind, key);
        assertEquals(1, rows.size(), () -> "links " + rows);
        return rows.getFirst();
    }

    private static String column(String target) {
        return switch (target) {
            case "story" -> "story_id";
            case "task" -> "task_id";
            default -> throw new IllegalArgumentException(target);
        };
    }

    private Long targetId(String target, String name) {
        return Long.valueOf(apiSteps.resolve("{" + target + ":" + name + "}"));
    }

    private void gitHub(String event, byte[] body, String connectionName, String delivery, String secret)
            throws Exception {
        send(connectionId(connectionName), body, GitHubDeliveries.headers(event, delivery, body, secret));
    }

    private void send(Long connectionId, byte[] body, Map<String, String> headers) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/v1/scm/webhooks/" + connectionId)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body);
        headers.forEach(request::header);
        context.setResult(context.getMockMvc().perform(request));
    }

    private ScmConnection connection(String name) {
        return connectionRepository.findAll().stream().filter(connection -> connection.getName().equals(name))
                .findFirst().orElseThrow();
    }

    private Long connectionId(String name) {
        return connection(name).getId();
    }

    private static byte[] payload(String file) throws IOException {
        try (InputStream input = ScmSteps.class.getResourceAsStream("/scm/" + file)) {
            if (input == null) {
                throw new IOException("Missing payload " + file);
            }
            return input.readAllBytes();
        }
    }
}
