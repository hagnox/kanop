// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.datatable.DataTable;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.Principal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.PokerCards;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@RequiredArgsConstructor
public class McpSteps {

    /** Sorted names with their destructive hint, generated from {@code tools/list}. */
    private static final Path TOOL_CATALOGUE =
            Path.of(System.getProperty("basedir", "."), "src", "test", "resources", "mcp-tools.json");
    private static final String TOOL_CATALOGUE_UPDATE = "kanop.mcp.catalogue.update";

    private final Context context;
    private final ApiSteps apiSteps;
    private final UserRepository userRepository;
    private final JwtEncoder jwtEncoder;
    private final PublicEndpoints endpoints;
    private final JdbcTemplate jdbc;
    private final OAuth2AuthorizationService authorizations;
    private final RegisteredClientRepository clients;
    private final Map<String, String> rememberedBearers = new HashMap<>();

    @Given("the client has a bearer token for the user {string}")
    public void apiTokenFor(String username) {
        bearerToken(username, endpoints.apiResource(), PublicEndpoints.API_SCOPE);
    }

    @Given("the client has an MCP token for the user {string}")
    public void mcpTokenFor(String username) {
        bearerToken(username, endpoints.mcpResource(), "openid " + PublicEndpoints.MCP_SCOPE);
    }

    @Given("the client has a bearer token for the user {string} with audience {string} and scope {string}")
    public void bearerToken(String username, String audience, String scope) {
        bearerTokenIssuedBy(username, endpoints.issuer(), audience, scope);
    }

    @Given("the client has a bearer token for the user {string} issued by {string} with audience {string} and scope {string}")
    public void bearerTokenIssuedBy(String username, String issuer, String audience, String scope) {
        User user = userRepository.findByUsername(username).orElseThrow();
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(issuer)
                .subject(String.valueOf(user.getId()))
                // Like the authorization server's tokens: without an id, two tokens minted in the same second are equal.
                .id(java.util.UUID.randomUUID().toString())
                .claim("username", user.getUsername())
                .audience(List.of(audience))
                .claim("scope", scope)
                .issuedAt(now)
                .expiresAt(now.plusSeconds(900))
                .build();
        String token = jwtEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(SignatureAlgorithm.RS256).build(), claims)).getTokenValue();
        authorize(user, token, claims, Set.of(scope.split(" ")));
        context.getHeaders().put("Authorization", "Bearer " + token);
    }

    // Stored like the authorization of an authorization code grant: an OAuth access token is accepted only while
    // the authorization server holds it.
    private void authorize(User user, String token, JwtClaimsSet claims, Set<String> scopes) {
        KanopPrincipal principal = KanopPrincipal.of(user);
        authorizations.save(OAuth2Authorization.withRegisteredClient(clients.findByClientId("kanop-mcp"))
                .principalName(user.getUsername())
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .authorizedScopes(scopes)
                .token(new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, token, claims.getIssuedAt(),
                        claims.getExpiresAt(), scopes))
                .attribute(Principal.class.getName(), UsernamePasswordAuthenticationToken.authenticated(
                        principal, null, principal.getAuthorities()))
                .build());
    }

    @When("the client calls the MCP method {string}")
    public void callMethod(String method) throws Exception {
        send("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"" + method + "\"}");
    }

    @When("the client calls the MCP tool {string} with arguments")
    public void callTool(String name, String arguments) throws Exception {
        send("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"" + name
                + "\",\"arguments\":" + apiSteps.resolve(arguments) + "}}");
    }

    @Then("the MCP tool list contains")
    public void toolNames(DataTable table) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<String> actual = JsonPath.read(body, "$.result.tools[*].name");
        assertThat(actual).containsAll(table.asList());
    }

    @Then("the MCP tool list does not contain")
    public void toolNamesAbsent(DataTable table) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<String> actual = JsonPath.read(body, "$.result.tools[*].name");
        assertThat(actual).doesNotContainAnyElementsOf(table.asList());
    }

    @Then("the MCP tool call is refused as unknown")
    public void toolUnknown() throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        assertThat(body).as("MCP answer").containsIgnoringCase("unknown tool");
    }

    /**
     * The one place that notices a tool being added, renamed or removed: the CLI tests, the e2e suite and the site
     * read the catalogue file instead of a count of their own.
     */
    @Then("the MCP server exposes the tools of the catalogue")
    public void toolCatalogue() throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Map<String, Object>> tools = JsonPath.read(body, "$.result.tools[*]");
        List<String> names = tools.stream().map(tool -> (String) tool.get("name")).toList();
        assertThat(names).doesNotHaveDuplicates().allMatch(name -> name.matches("[a-z][a-z_]*"));
        String actual = toolCatalogueJson(tools);
        if (Boolean.getBoolean(TOOL_CATALOGUE_UPDATE)) {
            Files.writeString(TOOL_CATALOGUE, actual);
            return;
        }
        assertThat(actual)
                .as("MCP tools against %s; after adding, renaming or removing a tool, regenerate it with"
                        + " mvn test -Dcucumber.filter.tags=@mcp-catalogue -D%s=true (in backend/)",
                        TOOL_CATALOGUE, TOOL_CATALOGUE_UPDATE)
                .isEqualTo(Files.readString(TOOL_CATALOGUE).replace("\r\n", "\n"));
    }

    private static String toolCatalogueJson(List<Map<String, Object>> tools) {
        List<String> lines = tools.stream()
                .sorted(Comparator.comparing(tool -> (String) tool.get("name")))
                .map(tool -> "  {\"name\": \"%s\", \"destructive\": %s}".formatted(tool.get("name"), isDestructive(tool)))
                .toList();
        return "[\n" + String.join(",\n", lines) + "\n]\n";
    }

    private static boolean isDestructive(Map<String, Object> tool) {
        return tool.get("annotations") instanceof Map<?, ?> annotations
                && Boolean.TRUE.equals(annotations.get("destructiveHint"));
    }

    @Then("the MCP tool {string} is marked destructive")
    public void toolDestructive(String name) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Boolean> hints = JsonPath.read(body, "$.result.tools[?(@.name=='" + name + "')].annotations.destructiveHint");
        List<String> descriptions = JsonPath.read(body, "$.result.tools[?(@.name=='" + name + "')].description");
        assertThat(hints).containsExactly(true);
        assertThat(descriptions.getFirst()).startsWith("Destructive");
    }

    @Then("the MCP tool {string} is not marked destructive")
    public void toolNotDestructive(String name) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Boolean> hints = JsonPath.read(body, "$.result.tools[?(@.name=='" + name + "')].annotations.destructiveHint");
        assertThat(hints).containsExactly(false);
    }

    @Then("the MCP tool {string} has the parameters {string}")
    public void toolParameters(String name, String parameters) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Map<String, Object>> properties = JsonPath.read(body,
                "$.result.tools[?(@.name=='" + name + "')].inputSchema.properties");
        assertThat(properties).hasSize(1);
        assertThat(properties.getFirst().keySet()).containsExactlyInAnyOrder(parameters.split(","));
    }

    @Then("the MCP tool {string} has no parameter")
    public void toolWithoutParameters(String name) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Map<String, Object>> properties = JsonPath.read(body,
                "$.result.tools[?(@.name=='" + name + "')].inputSchema.properties");
        assertThat(properties.stream().flatMap(schema -> schema.keySet().stream())).isEmpty();
    }

    @Then("no MCP tool has a parameter whose name contains {string}")
    public void noParameterLike(String fragment) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Map<String, Object>> properties = JsonPath.read(body, "$.result.tools[*].inputSchema.properties");
        assertThat(properties).isNotEmpty();
        assertThat(properties.stream().flatMap(schema -> schema.keySet().stream()))
                .noneMatch(name -> name.toLowerCase(Locale.ROOT).contains(fragment));
    }

    @Then("the MCP tool call succeeds")
    public void toolSucceeds() throws Exception {
        context.getResult().andExpect(status().isOk());
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        Boolean error = JsonPath.read(body, "$.result.isError");
        assertThat(error).as("tool error: %s", error ? toolText() : "").isFalse();
    }

    @Then("the MCP tool call fails with {string}")
    public void toolFails(String code) throws Exception {
        context.getResult().andExpect(status().isOk()).andExpect(jsonPath("$.result.isError").value(true));
        String text = toolText();
        assertThat(text).startsWith(code).doesNotContain("\n");
        assertThat(text.indexOf(code, code.length())).as("error text repeated: %s", text).isNegative();
    }

    @Then("the MCP tool call fails with exactly {string}")
    public void toolFailsExactly(String text) throws Exception {
        context.getResult().andExpect(status().isOk()).andExpect(jsonPath("$.result.isError").value(true));
        assertThat(toolText()).isEqualTo(text);
    }

    @Then("the MCP tool result field {string} is {string}")
    public void toolField(String path, String expected) throws Exception {
        Object actual = JsonPath.read(toolText(), path);
        assertThat(String.valueOf(actual)).isEqualTo(apiSteps.resolve(expected));
    }

    @Then("the poker vote of the MCP tool result hides every card but the own card {string}")
    public void toolPokerHidden(String ownCard) throws Exception {
        PokerCards.assertHidden(toolText(), "$", ownCard);
    }

    @Then("the MCP tool result text contains {string}")
    public void toolTextContains(String fragment) throws Exception {
        assertThat(toolText()).contains(fragment);
    }

    @Then("the MCP tool result text has {int} lines")
    public void toolTextLines(int lines) throws Exception {
        assertThat(toolText().lines()).hasSize(lines);
    }

    @Then("the MCP tool result body does not contain {string}")
    public void toolTextLacks(String fragment) throws Exception {
        assertThat(toolText()).doesNotContain(fragment);
    }

    @Then("the MCP tool result has {int} items")
    public void toolItems(int size) throws Exception {
        List<?> items = parsedResult(toolText());
        assertThat(items).hasSize(size);
    }

    @Then("the MCP tool result item {int} field {string} is {string}")
    public void toolItemField(int index, String path, String expected) throws Exception {
        Object actual = JsonPath.read(toolText(), "$[" + index + "]" + path.substring(1));
        assertThat(String.valueOf(actual)).isEqualTo(expected);
    }

    @Then("the response header {string} contains {string}")
    public void headerContains(String name, String fragment) throws Exception {
        assertThat(context.getResult().andReturn().getResponse().getHeader(name)).contains(fragment);
    }

    @Given("the client uses the token of the last response as bearer")
    public void useCreatedToken() throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        useBearer(JsonPath.read(body, "$.token"));
    }

    public void useBearer(String token) {
        context.setAuth(null);
        context.setSession(null);
        context.getHeaders().put("Authorization", "Bearer " + token);
    }

    @Given("the client remembers its bearer token as {string}")
    public void rememberBearer(String name) {
        rememberedBearers.put(name, context.getHeaders().get("Authorization"));
    }

    @When("the client uses the remembered bearer token {string}")
    public void useRememberedBearer(String name) {
        context.getHeaders().put("Authorization", rememberedBearers.get(name));
    }

    @Given("the client no longer sends a bearer token")
    public void noBearer() {
        context.getHeaders().remove("Authorization");
    }

    @Given("the personal access token {string} is expired in the database")
    public void expire(String name) {
        jdbc.update("update personal_access_token set expires_at = ? where name = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(60)), name);
    }

    @Given("the personal access token {string} is revoked in the database")
    public void revoke(String name) {
        jdbc.update("update personal_access_token set revoked_at = ? where name = ?",
                java.sql.Timestamp.from(Instant.now()), name);
    }

    @Given("the user {string} has {int} active personal access tokens")
    public void filler(String username, int count) {
        Long userId = userRepository.findByUsername(username).orElseThrow().getId();
        Instant now = Instant.now();
        for (int i = 0; i < count; i++) {
            jdbc.update("insert into personal_access_token (created_at, updated_at, user_id, jti, name, scopes, expires_at) "
                            + "values (?, ?, ?, ?, ?, 'kanop.mcp', ?)",
                    java.sql.Timestamp.from(now), java.sql.Timestamp.from(now), userId,
                    java.util.UUID.randomUUID().toString(), "filler " + i,
                    java.sql.Timestamp.from(now.plusSeconds(86400)));
        }
    }

    private List<?> parsedResult(String text) {
        Object parsed = JsonPath.read(text, "$");
        return new ArrayList<>((List<?>) parsed);
    }

    String toolText() throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.result.content[0].text");
    }

    private void send(String json) throws Exception {
        MockHttpServletRequestBuilder builder = post("/mcp")
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
                .content(json);
        context.getHeaders().forEach(builder::header);
        if (context.getAuth() != null) {
            builder.with(context.getAuth());
        }
        context.setResult(context.getMockMvc().perform(builder));
    }
}
