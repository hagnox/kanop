// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRun;
import org.tbounsiar.kanop.api.repository.ScriptRunRepository;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.endpoint.EndpointRateLimiter;
import org.tbounsiar.kanop.support.GitHubDeliveries;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

@RequiredArgsConstructor
public class EndpointSteps {

    private final ApiSteps apiSteps;
    private final Context context;
    private final EndpointRateLimiter rateLimiter;
    private final ScriptRunRepository runs;
    private final JdbcTemplate jdbc;
    private final ScriptHistory history;
    private final Clock clock;

    private String lastPath;
    private String lastBody;

    @Before
    public void resetRateLimits() {
        rateLimiter.clear();
    }

    @When("the client posts to {string} the body {string} signed with {string}")
    public void postSigned(String path, String body, String secret) throws Exception {
        postSignedAt(path, body, secret, 0);
    }

    @When("the client posts to {string} the body {string} signed with {string} {long} seconds ago")
    public void postSignedAt(String path, String body, String secret, long age) throws Exception {
        String timestamp = String.valueOf(Instant.now().getEpochSecond() - age);
        context.getHeaders().put("X-Timestamp", timestamp);
        context.getHeaders().put("X-Signature",
                "sha256=" + HexFormat.of().formatHex(hmac(secret, signedText(timestamp, "POST", path, body))));
        send(path, body);
    }

    @When("the client posts to {string} the body {string} signed with {string} {int} times")
    public void postSignedRepeatedly(String path, String body, String secret, int times) throws Exception {
        for (int i = 0; i < times; i++) {
            postSigned(path, body, secret);
        }
    }

    @When("GitHub posts to {string} the {string} event {string} as delivery {string} signed with {string}")
    public void gitHubPost(String path, String event, String body, String delivery, String secret) throws Exception {
        context.getHeaders().putAll(GitHubDeliveries.headers(event, delivery, body.getBytes(StandardCharsets.UTF_8),
                secret));
        send(path, body);
    }

    @When("GitHub posts again the same delivery")
    public void gitHubPostAgain() throws Exception {
        send(lastPath, lastBody);
    }

    @When("GitHub posts again the same delivery {int} times")
    public void gitHubPostAgainRepeatedly(int times) throws Exception {
        for (int i = 0; i < times; i++) {
            gitHubPostAgain();
        }
    }

    @When("GitHub posts again the same delivery as delivery {string}")
    public void gitHubPostAgainAs(String delivery) throws Exception {
        context.getHeaders().put("X-GitHub-Delivery", delivery);
        send(lastPath, lastBody);
    }

    @Then("the endpoint {string} remembers {int} deliver(y)(ies)")
    public void remembersDeliveries(String endpoint, int count) {
        assertEquals(count, jdbc.queryForObject("select count(*) from script_delivery where endpoint_name = ?",
                Integer.class, endpoint));
    }

    @Given("the deliveries of the endpoint {string} were received {int} days ago")
    public void deliveriesAged(String endpoint, int days) {
        jdbc.update("update script_delivery set received_at = ? where endpoint_name = ?",
                Timestamp.from(Instant.now(clock).minus(Duration.ofDays(days))), endpoint);
    }

    @Given("the script history is purged")
    public void purgeHistory() {
        history.purge();
    }

    @When("the client posts to {string} the body {string} signed in base64 with {string}")
    public void postSignedBase64(String path, String body, String secret) throws Exception {
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        context.getHeaders().put("X-Timestamp", timestamp);
        context.getHeaders().put("X-Signature",
                Base64.getEncoder().encodeToString(hmac(secret, signedText(timestamp, "POST", path, body))));
        send(path, body);
    }

    @When("the client signs {word} {string} with the body {string} using {string}")
    public void sign(String method, String target, String body, String secret) throws Exception {
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        context.getHeaders().put("X-Timestamp", timestamp);
        context.getHeaders().put("X-Signature",
                "sha256=" + HexFormat.of().formatHex(hmac(secret, signedText(timestamp, method, target, body))));
        lastBody = body;
    }

    @When("the client sends the signed request to {word} {string}")
    public void sendSigned(String method, String target) throws Exception {
        apiSteps.send(request(HttpMethod.valueOf(method), target)
                .contentType(MediaType.APPLICATION_JSON)
                .content(lastBody));
    }

    @Given("the client calls from the address {string}")
    public void fromAddress(String address) {
        context.setRemoteAddress(address);
    }

    // The URI is sent as written: unlike a URI template, its percent-escapes (%09) are not encoded again.
    @When("the client calls {word} the raw URI {string}")
    public void callRaw(String method, String uri) throws Exception {
        apiSteps.send(request(HttpMethod.valueOf(method), URI.create(uri)));
    }

    @When("the client posts again the same signed request with the signature in upper case")
    public void postAgainUpperCase() throws Exception {
        String signature = context.getHeaders().get("X-Signature");
        context.getHeaders().put("X-Signature", "sha256=" + signature.substring(7).toUpperCase(Locale.ROOT));
        send(lastPath, lastBody);
    }

    @When("the client posts again the same signed request without base64 padding")
    public void postAgainUnpadded() throws Exception {
        context.getHeaders().put("X-Signature", context.getHeaders().get("X-Signature").replace("=", ""));
        send(lastPath, lastBody);
    }

    @When("the client calls GET {string} {int} times")
    public void callRepeatedly(String path, int times) throws Exception {
        for (int i = 0; i < times; i++) {
            apiSteps.call("GET", path);
        }
    }

    @Given("the client sends the CSRF token")
    public void withCsrf() {
        context.setCsrfEnabled(true);
    }

    @When("the client posts the body {string} to {string}")
    public void postRaw(String body, String path) throws Exception {
        send(path, body);
    }

    @When("the client posts again the same signed request")
    public void postAgain() throws Exception {
        send(lastPath, lastBody);
    }

    @When("the client posts to {string} the body {string} without signature")
    public void postUnsigned(String path, String body) throws Exception {
        context.getHeaders().remove("X-Signature");
        context.getHeaders().remove("X-Timestamp");
        send(path, body);
    }

    @When("the client posts to {string} a signed body of {int} bytes")
    public void postLargeSigned(String path, int size) throws Exception {
        postSigned(path, "{\"event\": \"" + "x".repeat(Math.max(0, size - 13)) + "\"}", "test-only-webhook-secret");
    }

    @Then("the response header {string} is {string}")
    public void responseHeader(String name, String value) throws Exception {
        context.getResult().andExpect(header().string(name, value));
    }

    @Then("the response header {string} is not null")
    public void responseHeaderPresent(String name) throws Exception {
        context.getResult().andExpect(header().exists(name));
    }

    @Then("the endpoint {string} has no run")
    public void noRun(String name) {
        assertTrue(runs.findByKindAndNameOrderById(ScriptKind.ENDPOINT, name).isEmpty());
    }

    @Then("the response has no header {string}")
    public void noResponseHeader(String name) throws Exception {
        context.getResult().andExpect(header().doesNotExist(name));
    }

    @Then("the response text contains {string}")
    public void textContains(String text) throws Exception {
        assertThat(context.getResult().andReturn().getResponse().getContentAsString()).contains(text);
    }

    @Then("the response text has {int} lines")
    public void textLines(int lines) throws Exception {
        assertThat(context.getResult().andReturn().getResponse().getContentAsString().lines()).hasSize(lines);
    }

    @Then("the response body does not contain {string}")
    public void bodyWithout(String text) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        assertFalse(body.contains(text), body);
    }

    @Then("the comment {string} was written by {string}")
    public void commentAuthor(String body, String username) {
        List<String> authors = jdbc.queryForList("select u.username from comment c join app_user u "
                + "on u.id = c.author_id where c.body = ?", String.class, body);
        assertEquals(List.of(username), authors);
    }

    @Then("the endpoint {string} has a run with the status {word} called by {string}")
    public void endpointRun(String name, String status, String caller) {
        List<ScriptRun> found = runs.findByKindAndNameOrderById(ScriptKind.ENDPOINT, name);
        assertTrue(found.stream().anyMatch(run -> run.getStatus().name().equals(status)
                        && caller.equals(run.getCaller())),
                () -> found.stream().map(run -> run.getStatus() + "/" + run.getCaller()).toList().toString());
    }

    @Then("the endpoint {string} has a run with the status {word} called by the user {string}")
    public void endpointRunByUser(String name, String status, String username) {
        endpointRun(name, status, apiSteps.resolve("{user:" + username + "}"));
    }

    @Then("the response body is empty")
    public void emptyBody() throws Exception {
        context.getResult().andExpect(content().string(""));
    }

    private void send(String path, String body) throws Exception {
        lastPath = path;
        lastBody = body;
        apiSteps.callWithBody("POST", path, body);
    }

    // What an hmac endpoint signs: timestamp, method, path, query string as sent, body, one per line.
    private static String signedText(String timestamp, String method, String target, String body) {
        int question = target.indexOf('?');
        String path = question < 0 ? target : target.substring(0, question);
        String query = question < 0 ? "" : target.substring(question + 1);
        return timestamp + "\n" + method + "\n" + path + "\n" + query + "\n" + body;
    }

    private static byte[] hmac(String secret, String payload) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
    }
}
