// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletResponse;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.context.Context;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

@RequiredArgsConstructor
public class ScimSteps {

    private final Context context;
    private final ApiSteps apiSteps;
    private final UserSteps userSteps;
    private final McpSteps mcpSteps;
    private final UserRepository userRepository;
    private final PersonalAccessTokenRepository tokenRepository;
    private final TeamRepository teamRepository;

    @Given("the administrator {string} holds a token with the scopes {string}")
    public void holdsToken(String username, String scopes) throws Exception {
        context.getHeaders().remove("Authorization");
        userSteps.loggedInAs(username);
        String list = String.join("\", \"", scopes.split(",\\s*"));
        apiSteps.callWithBody("POST", "/api/v1/me/tokens",
                "{\"name\": \"directory\", \"scopes\": [\"" + list + "\"]}");
        assertThat(context.getResult().andReturn().getResponse().getStatus()).isEqualTo(201);
        mcpSteps.useCreatedToken();
    }

    @Given("the identity provider uses a SCIM token of {string}")
    public void scimToken(String username) throws Exception {
        holdsToken(username, "kanop.scim");
    }

    @When("the identity provider calls {word} {string}")
    public void call(String method, String path) throws Exception {
        apiSteps.send(request(HttpMethod.valueOf(method), apiSteps.resolve(path))
                .header(HttpHeaders.ACCEPT, ScimSchemas.MEDIA_TYPE));
    }

    @When("the identity provider calls {word} {string} with body")
    public void callWithBody(String method, String path, String body) throws Exception {
        apiSteps.send(request(HttpMethod.valueOf(method), apiSteps.resolve(path))
                .header(HttpHeaders.ACCEPT, ScimSchemas.MEDIA_TYPE)
                .contentType(ScimSchemas.MEDIA_TYPE)
                .content(apiSteps.resolve(body)));
    }

    @When("the identity provider filters {string} on {word} with a value of {int} characters")
    public void longFilter(String path, String attribute, int length) throws Exception {
        apiSteps.send(request(HttpMethod.GET, path).param("filter", attribute + " eq \"" + "a".repeat(length) + "\"")
                .header(HttpHeaders.ACCEPT, ScimSchemas.MEDIA_TYPE));
    }

    // Payloads recorded from the identity providers, under src/test/resources/scim/<provider>/.
    @When("the identity provider calls {word} {string} with the payload {string}")
    public void callWithPayload(String method, String path, String file) throws Exception {
        callWithBody(method, path, payload(file));
    }

    @Then("the response is a SCIM error with status {int}")
    public void scimError(int status) throws Exception {
        MockHttpServletResponse response = context.getResult().andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(status);
        assertThat(response.getContentType()).startsWith(ScimSchemas.MEDIA_TYPE);
        String body = response.getContentAsString();
        assertThat(JsonPath.<List<String>>read(body, "$.schemas")).containsExactly(ScimSchemas.ERROR);
        assertThat(JsonPath.<String>read(body, "$.status")).isEqualTo(String.valueOf(status));
    }

    @Then("the SCIM error detail contains {string}")
    public void errorDetail(String fragment) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<String>read(body, "$.detail")).contains(fragment);
    }

    @Then("the response is SCIM JSON")
    public void scimJson() {
        assertThat(context.getResult().andReturn().getResponse().getContentType())
                .startsWith(ScimSchemas.MEDIA_TYPE);
    }

    @Then("the user {string} has no active personal access token")
    public void noActiveToken(String username) {
        Long id = userRepository.findByUsername(username).orElseThrow().getId();
        assertThat(tokenRepository.countActive(id, Instant.now())).isZero();
    }

    @Then("the account {string} is {word} with the external id {string}")
    public void accountState(String username, String state, String externalId) {
        User user = userRepository.findByUsername(username).orElseThrow();
        assertThat(user.isEnabled()).isEqualTo("enabled".equals(state));
        assertThat(user.getExternalId()).isEqualTo("none".equals(externalId) ? null : externalId);
    }

    @Then("the team {string} is owned by {string} and was created by the directory")
    public void provisionedTeam(String name, String owner) {
        Team team = teamRepository.findAllSorted().stream().filter(candidate -> candidate.getName().equals(name))
                .findFirst().orElseThrow();
        assertThat(team.getOwner().getUsername()).isEqualTo(owner);
        assertThat(team.isProvisioned()).isTrue();
    }

    private static String payload(String file) throws IOException {
        try (InputStream in = ScimSteps.class.getResourceAsStream("/scim/" + file)) {
            assertThat(in).as("payload /scim/" + file).isNotNull();
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
