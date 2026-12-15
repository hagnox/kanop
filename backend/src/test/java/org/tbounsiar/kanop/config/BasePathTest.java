// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.filter.annotation.TypeExcludeFilters;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.tbounsiar.kanop.api.service.PublicLinks;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Kanop served under a base path, as the image runs it behind a proxy that forwards /kanop/ without stripping it:
 * the shell, the cookies, the OAuth and MCP discovery documents and the links all carry the prefix.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:kanopbasepath;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "kanop.base-path=/kanop/",
        "kanop.public-url=https://kanop.example.test/kanop",
        "kanop.auth.token.allow-generated-key=true"})
@ActiveProfiles("prod")
@TypeExcludeFilters(ProductionProfileTest.ApplicationBeansOnly.class)
@DirtiesContext
class BasePathTest {

    private static final String PUBLIC = "https://kanop.example.test/kanop";
    private static final String CSRF_COOKIE = "__Host-XSRF-TOKEN";
    private static final String ADMIN = "base.admin";
    private static final String ADMIN_PASSWORD = UUID.randomUUID().toString();

    @DynamicPropertySource
    static void administrator(DynamicPropertyRegistry registry) {
        registry.add("kanop.admin.username", () -> ADMIN);
        registry.add("kanop.admin.email", () -> "base.admin@example.test");
        registry.add("kanop.admin.password", () -> ADMIN_PASSWORD);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private PublicLinks links;

    @Autowired
    private JdbcTemplate jdbc;

    private final HttpClient http = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();

    // A new database starts with programmatic access off; the token and MCP checks below need it on.
    @BeforeEach
    void programmaticAccessOn() {
        jdbc.update("update programmatic_access_settings set personal_tokens_enabled = true, mcp_enabled = true");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/kanop/", "/kanop/index.html", "/kanop/projects/1/backlog", "/kanop/login",
            "/kanop/consent?client_id=kanop-mcp&scope=openid&state=s"})
    void theShellResolvesItsUrlsUnderTheBasePath(String path) throws Exception {
        HttpResponse<String> response = get(path);

        assertThat(response.statusCode()).as(path).isEqualTo(200);
        assertThat(response.body()).contains("<base href=\"/kanop/\"").doesNotContain("<base href=\"/\"");
    }

    @Test
    void nothingIsServedOutsideTheBasePath() throws Exception {
        assertThat(get("/projects/1").statusCode()).isEqualTo(404);
        assertThat(get("/api/v1/auth/config").statusCode()).isEqualTo(404);
        assertThat(get("/actuator/health").statusCode()).isEqualTo(404);
    }

    @Test
    void theHealthProbeIsUnderTheBasePath() throws Exception {
        HttpResponse<String> response = get("/kanop/actuator/health");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("\"status\":\"UP\"");
    }

    @Test
    void theSessionCookieIsScopedToTheBasePathAndTheCsrfCookieKeepsTheHostPrefixRules() throws Exception {
        HttpResponse<String> config = get("/kanop/api/v1/auth/config");
        assertThat(List.of(setCookie(config, CSRF_COOKIE).split("; "))).contains("Path=/", "Secure");

        HttpResponse<String> login = login(cookieValue(config, CSRF_COOKIE));

        assertThat(login.statusCode()).isEqualTo(200);
        assertThat(List.of(setCookie(login, "JSESSIONID").split("; "))).contains("Path=/kanop", "Secure", "HttpOnly");
        assertThat(login.headers().allValues("Set-Cookie")).filteredOn(header -> header.startsWith(CSRF_COOKIE + "="))
                .allSatisfy(header -> assertThat(List.of(header.split("; "))).contains("Path=/"));
    }

    @Test
    void theAuthorizationServerMetadataNamesTheIssuerWithItsPath() throws Exception {
        for (String document : List.of("/kanop/.well-known/oauth-authorization-server",
                "/kanop/.well-known/openid-configuration")) {
            JsonNode metadata = getJson(document);
            assertThat(metadata.get("issuer").asString()).as(document).isEqualTo(PUBLIC);
            assertThat(metadata.get("authorization_endpoint").asString()).isEqualTo(PUBLIC + "/oauth2/authorize");
            assertThat(metadata.get("token_endpoint").asString()).isEqualTo(PUBLIC + "/oauth2/token");
            assertThat(metadata.get("jwks_uri").asString()).isEqualTo(PUBLIC + "/oauth2/jwks");
        }
    }

    @Test
    void theMcpServerPointsAtItsMetadataUnderThePublicAddress() throws Exception {
        HttpResponse<String> anonymous = send(mcpCall().POST(BodyPublishers.ofString(TOOLS_LIST)));

        assertThat(anonymous.statusCode()).isEqualTo(401);
        assertThat(anonymous.headers().firstValue("WWW-Authenticate")).hasValueSatisfying(header -> assertThat(header)
                .contains("resource_metadata=\"" + PUBLIC + "/.well-known/oauth-protected-resource/mcp\""));
        JsonNode metadata = getJson("/kanop/.well-known/oauth-protected-resource/mcp");
        assertThat(metadata.get("resource").asString()).isEqualTo(PUBLIC + "/mcp");
        assertThat(metadata.get("authorization_servers").get(0).asString()).isEqualTo(PUBLIC);
    }

    @Test
    void anAuthorizationRequestOfASignedOutBrowserGoesToTheLoginPageUnderTheBasePath() throws Exception {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri("/kanop/oauth2/authorize?response_type=code"
                + "&client_id=kanop-mcp&scope=openid&redirect_uri=http://127.0.0.1:6274/oauth/callback&state=s"
                + "&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256"))
                .header("Accept", "text/html").GET());

        assertThat(response.statusCode()).isEqualTo(302);
        assertThat(response.headers().firstValue("Location")).hasValueSatisfying(location ->
                assertThat(URI.create(location).getPath()).isEqualTo("/kanop/login"));
    }

    // The token's issuer and audiences come from the public address; the API chain must still see its own paths.
    @Test
    void anAccessTokenWorksOnTheApiAndTheMcpServerUnderTheBasePath() throws Exception {
        String token = accessToken();

        HttpResponse<String> me = send(HttpRequest.newBuilder(uri("/kanop/api/v1/me"))
                .header("Authorization", "Bearer " + token).GET());
        HttpResponse<String> tools = send(mcpCall().header("Authorization", "Bearer " + token)
                .POST(BodyPublishers.ofString(TOOLS_LIST)));

        assertThat(me.statusCode()).as("GET /me: %s", me.body()).isEqualTo(200);
        assertThat(me.body()).contains("\"username\":\"" + ADMIN + "\"");
        assertThat(tools.statusCode()).as("tools/list: %s", tools.body()).isEqualTo(200);
        assertThat(tools.body()).contains("\"get_current_user\"");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/kanop/api/v1/auth/login", "/kanop/api/v1/auth/%6cogin", "/kanop/api/v1/auth/%6Cogin",
            "/kanop/api/v1/auth/logou%74", "/kanop/%61pi/v1/auth/login"})
    void aBearerTokenNeverSkipsTheCsrfCheckOfTheSignInEndpointsHoweverTheyAreSpelled(String path) throws Exception {
        String token = accessToken();
        String form = "username=" + ADMIN + "&password=" + URLEncoder.encode(ADMIN_PASSWORD, StandardCharsets.UTF_8);

        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", "Bearer " + token)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(form)));

        assertThat(response.statusCode()).as("%s: %s", path, response.body()).isEqualTo(403);
        assertThat(response.headers().allValues("Set-Cookie")).noneMatch(header -> header.startsWith("JSESSIONID="));
    }

    private String accessToken() throws Exception {
        HttpResponse<String> config = get("/kanop/api/v1/auth/config");
        String xsrf = cookieValue(config, CSRF_COOKIE);
        HttpResponse<String> login = login(xsrf);
        String session = cookieValue(login, "JSESSIONID");
        String rotated = login.headers().allValues("Set-Cookie").stream()
                .filter(header -> header.startsWith(CSRF_COOKIE + "=") && !header.startsWith(CSRF_COOKIE + "=;"))
                .reduce((first, last) -> last)
                .map(header -> header.substring(CSRF_COOKIE.length() + 1, header.indexOf(';')))
                .orElse(xsrf);
        HttpResponse<String> created = send(HttpRequest.newBuilder(uri("/kanop/api/v1/me/tokens"))
                .header("Cookie", "JSESSIONID=" + session + "; " + CSRF_COOKIE + "=" + rotated)
                .header("X-XSRF-TOKEN", rotated)
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"name\": \"" + UUID.randomUUID()
                        + "\", \"scopes\": [\"kanop.mcp\", \"kanop.api\"]}")));
        assertThat(created.statusCode()).as("token creation: %s", created.body()).isEqualTo(201);
        return json.readTree(created.body()).get("token").asString();
    }

    private static final String KANOP_POLICY = "default-src https://kanop.example.test/kanop/;"
            + " script-src https://kanop.example.test/kanop/; style-src https://kanop.example.test/kanop/ 'unsafe-inline';"
            + " img-src https://kanop.example.test/kanop/ data: blob:; object-src 'none';"
            + " base-uri https://kanop.example.test/kanop/; form-action https://kanop.example.test/kanop/;"
            + " frame-ancestors 'none'";

    // One path per security chain: the shell (consent page included), API answers, an error page, the
    // authorization server and the MCP metadata.
    @ParameterizedTest
    @ValueSource(strings = {"/kanop/", "/kanop/consent?client_id=kanop-mcp&scope=openid&state=s",
            "/kanop/api/v1/auth/config", "/kanop/api/v1/me", "/kanop/no-such-file.js",
            "/kanop/.well-known/openid-configuration", "/kanop/.well-known/oauth-protected-resource/mcp"})
    void theContentSecurityPolicyNamesTheKanopAddressInsteadOfTheWholeOrigin(String path) throws Exception {
        HttpResponse<String> response = get(path);

        assertThat(response.headers().firstValue("Content-Security-Policy")).as("CSP of %s", path)
                .hasValue(KANOP_POLICY);
    }

    @Test
    void aForgeWebhookAnswerCarriesTheSamePolicy() throws Exception {
        HttpResponse<String> response = send(HttpRequest.newBuilder(uri("/kanop/api/v1/scm/webhooks/999999"))
                .header("Content-Type", "application/json").POST(BodyPublishers.ofString("{}")));

        assertThat(response.statusCode()).isGreaterThanOrEqualTo(400);
        assertThat(response.headers().firstValue("Content-Security-Policy")).hasValue(KANOP_POLICY);
    }

    @Test
    void linksInMailsAndForgeWebhookUrlsCarryTheBasePath() {
        assertThat(links.story(3L, 7L)).isEqualTo(PUBLIC + "/projects/3/backlog?story=7");
        assertThat(links.page("/api/v1/scm/webhooks/5")).isEqualTo(PUBLIC + "/api/v1/scm/webhooks/5");
    }

    private static final String TOOLS_LIST = "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\",\"params\":{}}";

    private HttpRequest.Builder mcpCall() {
        return HttpRequest.newBuilder(uri("/kanop/mcp"))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json, text/event-stream");
    }

    private HttpResponse<String> login(String xsrf) throws Exception {
        String form = "username=" + ADMIN + "&password=" + URLEncoder.encode(ADMIN_PASSWORD, StandardCharsets.UTF_8);
        return send(HttpRequest.newBuilder(uri("/kanop/api/v1/auth/login"))
                .header("Cookie", CSRF_COOKIE + "=" + xsrf).header("X-XSRF-TOKEN", xsrf)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(form)));
    }

    private JsonNode getJson(String path) throws Exception {
        HttpResponse<String> response = get(path);
        assertThat(response.statusCode()).as("%s: %s", path, response.body()).isEqualTo(200);
        return json.readTree(response.body());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + port + path);
    }

    private HttpResponse<String> get(String path) throws Exception {
        return send(HttpRequest.newBuilder(uri(path)).GET());
    }

    private HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
        return http.send(request.build(), BodyHandlers.ofString());
    }

    private static String setCookie(HttpResponse<?> response, String name) {
        return response.headers().allValues("Set-Cookie").stream()
                .filter(header -> header.startsWith(name + "="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("no " + name + " cookie in " + response.headers().map()));
    }

    private static String cookieValue(HttpResponse<?> response, String name) {
        String header = setCookie(response, name);
        return header.substring(name.length() + 1, header.indexOf(';'));
    }
}
