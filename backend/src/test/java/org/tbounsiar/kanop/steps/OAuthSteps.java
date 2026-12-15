// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jwt.SignedJWT;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Collection;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;
import org.tbounsiar.kanop.context.Context;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@RequiredArgsConstructor
public class OAuthSteps {

    private static final String REDIRECT_URI = "http://127.0.0.1:6274/oauth/callback";

    private final Context context;
    private final McpSteps mcpSteps;
    private final UserSteps userSteps;

    private String accessToken;
    private String idToken;
    private String refreshToken;

    // Signs in through the login form: the ID token needs the authentication time that a real login records.
    @Given("the client {string} obtains tokens for the user {string} with scope {string}")
    public void obtainTokens(String clientId, String username, String scope) throws Exception {
        MockHttpSession signedIn = signIn(username);
        String verifier = codeVerifier();
        MockHttpServletResponse response = perform(authorize(clientId, scope, verifier).session(signedIn));
        if (isConsentPage(response)) {
            response = perform(consent(response, clientId, scope).session(signedIn));
        }
        assertThat(response.getStatus()).as("authorization response").isEqualTo(HttpStatus.FOUND.value());
        String code = UriComponentsBuilder.fromUriString(response.getRedirectedUrl()).build()
                .getQueryParams().getFirst("code");
        assertThat(code).as("authorization code in %s", response.getRedirectedUrl()).isNotBlank();
        MockHttpServletResponse tokens = perform(post("/oauth2/token")
                .accept(MediaType.APPLICATION_JSON)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .param("grant_type", "authorization_code")
                .param("code", code)
                .param("redirect_uri", REDIRECT_URI)
                .param("client_id", clientId)
                .param("code_verifier", verifier));
        String body = tokens.getContentAsString();
        assertThat(tokens.getStatus()).as("token response %s", body).isEqualTo(HttpStatus.OK.value());
        Map<String, Object> granted = JsonPath.read(body, "$");
        accessToken = (String) granted.get("access_token");
        idToken = (String) granted.get("id_token");
        refreshToken = (String) granted.get("refresh_token");
    }

    @When("the client {string} asks the user {string} to consent to the scope {string}")
    public void openConsentPage(String clientId, String username, String scope) throws Exception {
        MockHttpSession signedIn = signIn(username);
        context.setResult(context.getMockMvc().perform(authorize(clientId, scope, codeVerifier()).session(signedIn)));
    }

    @Then("the browser is sent to the consent page for the client {string} and the scope {string}")
    public void sentToConsentPage(String clientId, String scope) throws Exception {
        MockHttpServletResponse response = context.getResult().andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(HttpStatus.FOUND.value());
        URI location = URI.create(response.getRedirectedUrl());
        assertThat(location.getPath()).isEqualTo("/consent");
        assertThat(queryParameter(location.toString(), "client_id")).isEqualTo(clientId);
        assertThat(queryParameter(location.toString(), "scope").split(" ")).containsExactlyInAnyOrder(scope.split(" "));
        assertThat(queryParameter(location.toString(), "state")).isNotBlank();
    }

    // The consent page answers with XMLHttpRequest (Accept: application/json), approving every requested scope
    // or, to cancel, none.
    @When("the user {string} approves in JSON the consent asked by the client {string} for the scope {string}")
    public void approveInJson(String username, String clientId, String scope) throws Exception {
        answerInJson(username, clientId, scope, true);
    }

    @When("the user {string} cancels in JSON the consent asked by the client {string} for the scope {string}")
    public void cancelInJson(String username, String clientId, String scope) throws Exception {
        answerInJson(username, clientId, scope, false);
    }

    @Then("the JSON answer sends the browser to the client with a code and the state {string}")
    public void answerWithCode(String state) throws Exception {
        String redirectUri = jsonRedirectUri();
        assertThat(queryParameter(redirectUri, "code")).isNotBlank();
        assertThat(queryParameter(redirectUri, "state")).isEqualTo(state);
    }

    @Then("the JSON answer sends the browser to the client with the error {string} and the state {string}")
    public void answerWithError(String error, String state) throws Exception {
        String redirectUri = jsonRedirectUri();
        assertThat(queryParameter(redirectUri, "error")).isEqualTo(error);
        assertThat(queryParameter(redirectUri, "code")).isNull();
        assertThat(queryParameter(redirectUri, "state")).isEqualTo(state);
    }

    private void answerInJson(String username, String clientId, String scope, boolean approve) throws Exception {
        MockHttpSession signedIn = signIn(username);
        MockHttpServletResponse page = perform(authorize(clientId, scope, codeVerifier()).session(signedIn));
        assertThat(isConsentPage(page)).as("consent page asked").isTrue();
        context.setResult(context.getMockMvc().perform(consent(page, clientId, approve ? scope : "")
                .accept(MediaType.APPLICATION_JSON)
                .session(signedIn)));
    }

    private String jsonRedirectUri() throws Exception {
        MockHttpServletResponse response = context.getResult().andReturn().getResponse();
        assertThat(response.getStatus()).as("consent answer").isEqualTo(HttpStatus.OK.value());
        assertThat(response.getContentType()).startsWith(MediaType.APPLICATION_JSON_VALUE);
        String redirectUri = JsonPath.read(response.getContentAsString(), "$.redirectUri");
        assertThat(redirectUri).startsWith(REDIRECT_URI + "?");
        return redirectUri;
    }

    // Kanop's clients are public (PKCE, no secret): the authorization server issues them no refresh token, so a
    // grant lives as long as its access token.
    @Then("the OAuth token response has no refresh token")
    public void noRefreshToken() {
        assertThat(refreshToken).isNull();
    }

    @Given("the client uses the OAuth access token as bearer")
    public void useAccessToken() {
        mcpSteps.useBearer(accessToken);
    }

    @Given("the client uses the OAuth ID token as bearer")
    public void useIdToken() {
        mcpSteps.useBearer(idToken);
    }

    @Then("the claim {string} of the OAuth access token is {string}")
    public void accessTokenClaim(String name, String expected) throws Exception {
        assertThat(claim(accessToken, name)).isEqualTo(expected);
    }

    @Then("the claim {string} of the OAuth ID token is {string}")
    public void idTokenClaim(String name, String expected) throws Exception {
        assertThat(claim(idToken, name)).isEqualTo(expected);
    }

    private static boolean isConsentPage(MockHttpServletResponse response) {
        return response.getStatus() == HttpStatus.FOUND.value()
                && URI.create(response.getRedirectedUrl()).getPath().equals("/consent");
    }

    // The post of the consent page, with the state the authorization endpoint gave it: every requested scope is
    // approved (openid is added back by the server); an empty scope approves none, which is how the page cancels.
    private static MockHttpServletRequestBuilder consent(MockHttpServletResponse page, String clientId, String scope) {
        String state = queryParameter(page.getRedirectedUrl(), "state");
        assertThat(state).as("consent page state").isNotBlank();
        MockHttpServletRequestBuilder approval = post("/oauth2/authorize")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .param("client_id", clientId)
                .param("state", state);
        for (String requested : scope.split(" ")) {
            if (!requested.isEmpty() && !"openid".equals(requested)) {
                approval.param("scope", requested);
            }
        }
        return approval;
    }

    private static String queryParameter(String url, String name) {
        String value = UriComponentsBuilder.fromUriString(url).build().getQueryParams().getFirst(name);
        return value == null ? null : UriUtils.decode(value, StandardCharsets.UTF_8);
    }

    private MockHttpSession signIn(String username) throws Exception {
        userSteps.logsIn(username, UserSteps.DEFAULT_PASSWORD);
        assertThat(context.getSession()).as("session of %s", username).isNotNull();
        return context.getSession();
    }

    // The authorization endpoint reads a GET request from its query string only, not from parameters.
    private static MockHttpServletRequestBuilder authorize(String clientId, String scope, String verifier)
            throws Exception {
        URI uri = UriComponentsBuilder.fromPath("/oauth2/authorize")
                .queryParam("response_type", "code")
                .queryParam("client_id", clientId)
                .queryParam("scope", scope)
                .queryParam("redirect_uri", REDIRECT_URI)
                .queryParam("state", "client-state")
                .queryParam("code_challenge", codeChallenge(verifier))
                .queryParam("code_challenge_method", "S256")
                .encode()
                .build()
                .toUri();
        return get(uri);
    }

    private MockHttpServletResponse perform(MockHttpServletRequestBuilder request) throws Exception {
        return context.getMockMvc().perform(request).andReturn().getResponse();
    }

    private static String claim(String token, String name) throws Exception {
        Object value = SignedJWT.parse(token).getJWTClaimsSet().getClaim(name);
        return value instanceof Collection<?> values
                ? String.join(" ", values.stream().map(String::valueOf).toList())
                : String.valueOf(value);
    }

    private static String codeVerifier() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String codeChallenge(String verifier) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
    }
}
