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
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.TypeExcludeFilter;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.filter.annotation.TypeExcludeFilters;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.type.classreading.MetadataReader;
import org.springframework.core.type.classreading.MetadataReaderFactory;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * The prod profile as the Docker image runs it, reached over plain HTTP the way a TLS-terminating proxy
 * reaches it. Only what the test needs to start is set: a database, an https public URL, an administrator
 * and a signing key.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:kanopprod;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "kanop.public-url=https://kanop.example.test",
        // prod refuses the generated key; the keystore is outside what this test checks.
        "kanop.auth.token.allow-generated-key=true"})
@ActiveProfiles("prod")
@TypeExcludeFilters(ProductionProfileTest.ApplicationBeansOnly.class)
@DirtiesContext
class ProductionProfileTest {

    private static final String CSRF_COOKIE = "__Host-XSRF-TOKEN";
    private static final String ADMIN = "prod.admin";
    private static final String ADMIN_PASSWORD = UUID.randomUUID().toString();

    @DynamicPropertySource
    static void administrator(DynamicPropertyRegistry registry) {
        registry.add("kanop.admin.username", () -> ADMIN);
        registry.add("kanop.admin.email", () -> "prod.admin@example.test");
        registry.add("kanop.admin.password", () -> ADMIN_PASSWORD);
    }

    @LocalServerPort
    private int port;

    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void aPlainHttpResponseCarriesHstsAndASecureCsrfCookie() throws Exception {
        HttpResponse<String> response = get("/api/v1/auth/config");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Strict-Transport-Security"))
                .hasValueSatisfying(value -> assertThat(value).startsWith("max-age=31536000"));
        assertThat(List.of(setCookie(response, CSRF_COOKIE).split("; "))).contains("Path=/", "Secure")
                .noneMatch(attribute -> attribute.regionMatches(true, 0, "Domain=", 0, 7))
                .noneMatch(attribute -> attribute.equalsIgnoreCase("HttpOnly"));
        assertThat(response.headers().allValues("Set-Cookie")).noneMatch(header -> header.startsWith("XSRF-TOKEN="));
    }

    // Error pages are rendered on the container's error dispatch, which MockMvc does not perform.
    @ParameterizedTest
    @ValueSource(strings = {"/", "/projects/1", "/missing.js", "/api/v1/me", "/api/v1/unknown"})
    void pagesApiAnswersAndErrorPagesCarryTheSecurityPolicies(String path) throws Exception {
        HttpResponse<String> response = get(path);

        assertThat(response.headers().firstValue("Content-Security-Policy")).as("CSP of %s", path)
                .hasValueSatisfying(policy -> assertThat(policy).startsWith("default-src 'self'; script-src 'self';")
                        .contains("object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'"));
        assertThat(response.headers().firstValue("Referrer-Policy")).hasValue("same-origin");
        assertThat(response.headers().firstValue("Permissions-Policy"))
                .hasValueSatisfying(policy -> assertThat(policy).contains("camera=()", "microphone=()"));
    }

    @Test
    void theSessionCookieIsSecure() throws Exception {
        String xsrf = cookieValue(get("/api/v1/auth/config"), CSRF_COOKIE);
        String form = "username=" + ADMIN + "&password=" + URLEncoder.encode(ADMIN_PASSWORD, StandardCharsets.UTF_8);

        HttpResponse<String> login = send(withCsrf(HttpRequest.newBuilder(uri("/api/v1/auth/login")), xsrf)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(form)));

        assertThat(login.statusCode()).isEqualTo(200);
        assertThat(setCookie(login, "JSESSIONID")).contains("; Secure").contains("; HttpOnly")
                .containsIgnoringCase("; SameSite=Lax");
        assertThat(setCookie(login, CSRF_COOKIE)).contains("; Secure");
    }

    // MockMvc finds a session by its object: only a container shows that a copy of the old cookie is refused.
    @Test
    void aPasswordChangeGivesTheSessionANewIdAndTheOldCookieNoLongerWorks() throws Exception {
        BrowserSession admin = login(ADMIN, ADMIN_PASSWORD);
        String password = UUID.randomUUID().toString();
        HttpResponse<String> created = admin.send(HttpRequest.newBuilder(uri("/api/v1/admin/users"))
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"username\": \"rotating\", \"email\": \"rotating@example.test\", "
                        + "\"firstName\": \"Ro\", \"lastName\": \"Tating\", \"password\": \"" + password + "\"}")));
        assertThat(created.statusCode()).as("user creation: %s", created.body()).isEqualTo(201);
        Matcher id = Pattern.compile("\"id\":(\\d+)").matcher(created.body());
        assertThat(id.find()).as("id in %s", created.body()).isTrue();
        String userId = id.group(1);
        BrowserSession before = login("rotating", password);

        HttpResponse<String> change = before.send(HttpRequest.newBuilder(uri("/api/v1/me/password"))
                .header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("{\"currentPassword\": \"" + password + "\", \"newPassword\": \""
                        + UUID.randomUUID() + "\"}")));

        assertThat(change.statusCode()).isEqualTo(204);
        BrowserSession after = before.withSession(cookieValue(change, "JSESSIONID"));
        assertThat(after.sessionId()).isNotEqualTo(before.sessionId());
        assertThat(before.send(HttpRequest.newBuilder(uri("/api/v1/me")).GET()).statusCode()).isEqualTo(401);
        assertThat(after.send(HttpRequest.newBuilder(uri("/api/v1/me")).GET()).statusCode()).isEqualTo(200);

        HttpResponse<String> disabled = admin.send(HttpRequest.newBuilder(uri("/api/v1/admin/users/" + userId
                        + "/enabled")).header("Content-Type", "application/json")
                .PUT(BodyPublishers.ofString("{\"enabled\": false}")));
        assertThat(disabled.statusCode()).isEqualTo(200);
        assertThat(after.send(HttpRequest.newBuilder(uri("/api/v1/me")).GET()).statusCode()).isEqualTo(401);
    }

    // The bearer resolver and the login filter must read the same path: the decoded one the chains match.
    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/auth/login", "/api/v1/auth/%6cogin", "/api/v1/auth/logou%74",
            "/%61pi/v1/auth/login"})
    void aBearerTokenNeverSkipsTheCsrfCheckOfTheSignInEndpointsHoweverTheyAreSpelled(String path) throws Exception {
        HttpResponse<String> created = login(ADMIN, ADMIN_PASSWORD).send(
                HttpRequest.newBuilder(uri("/api/v1/me/tokens"))
                        .header("Content-Type", "application/json")
                        .POST(BodyPublishers.ofString("{\"name\": \"" + UUID.randomUUID()
                                + "\", \"scopes\": [\"kanop.api\"]}")));
        assertThat(created.statusCode()).as("token creation: %s", created.body()).isEqualTo(201);
        Matcher token = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(created.body());
        assertThat(token.find()).isTrue();
        String form = "username=" + ADMIN + "&password=" + URLEncoder.encode(ADMIN_PASSWORD, StandardCharsets.UTF_8);

        HttpResponse<String> response = send(HttpRequest.newBuilder(uri(path))
                .header("Authorization", "Bearer " + token.group(1))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(form)));

        assertThat(response.statusCode()).as("%s: %s", path, response.body()).isEqualTo(403);
        assertThat(response.headers().allValues("Set-Cookie")).noneMatch(header -> header.startsWith("JSESSIONID="));
    }

    @Test
    void nobodyCanRegister() throws Exception {
        HttpResponse<String> config = get("/api/v1/auth/config");
        assertThat(config.body()).contains("\"registrationEnabled\":false");

        HttpResponse<String> register = send(withCsrf(HttpRequest.newBuilder(uri("/api/v1/auth/register")),
                cookieValue(config, CSRF_COOKIE))
                .header("Content-Type", "application/json")
                .POST(BodyPublishers.ofString("{\"username\": \"newbie\", \"email\": \"newbie@example.test\", "
                        + "\"password\": \"a-long-enough-secret\", \"firstName\": \"New\", \"lastName\": \"Bie\"}")));

        assertThat(register.statusCode()).isEqualTo(403);
        assertThat(register.body()).contains("REGISTRATION_DISABLED");
    }

    // The stubs and the scenario context of the Cucumber suite need the beans of the test profile.
    static final class ApplicationBeansOnly extends TypeExcludeFilter {

        @Override
        public boolean match(MetadataReader reader, MetadataReaderFactory factory) {
            String name = reader.getClassMetadata().getClassName();
            return name.startsWith("org.tbounsiar.kanop.support.") || name.startsWith("org.tbounsiar.kanop.context.");
        }

        @Override
        public boolean equals(Object other) {
            return other != null && other.getClass() == getClass();
        }

        @Override
        public int hashCode() {
            return getClass().hashCode();
        }
    }

    private BrowserSession login(String username, String password) throws Exception {
        String xsrf = cookieValue(get("/api/v1/auth/config"), CSRF_COOKIE);
        String form = "username=" + URLEncoder.encode(username, StandardCharsets.UTF_8)
                + "&password=" + URLEncoder.encode(password, StandardCharsets.UTF_8);
        HttpResponse<String> login = send(withCsrf(HttpRequest.newBuilder(uri("/api/v1/auth/login")), xsrf)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(BodyPublishers.ofString(form)));
        assertThat(login.statusCode()).as("login of %s", username).isEqualTo(200);
        // The login clears the CSRF cookie and sets the rotated token after it.
        String rotated = login.headers().allValues("Set-Cookie").stream()
                .filter(header -> header.startsWith(CSRF_COOKIE + "=") && !header.startsWith(CSRF_COOKIE + "=;"))
                .reduce((first, last) -> last)
                .map(header -> header.substring(CSRF_COOKIE.length() + 1, header.indexOf(';')))
                .orElse(xsrf);
        return new BrowserSession(cookieValue(login, "JSESSIONID"), rotated);
    }

    // What a browser sends: the session cookie, the CSRF cookie and its header copy.
    private record BrowserSession(String sessionId, String xsrf) {

        BrowserSession withSession(String id) {
            return new BrowserSession(id, xsrf);
        }

        HttpResponse<String> send(HttpRequest.Builder request) throws Exception {
            return HttpClient.newHttpClient().send(request
                    .header("Cookie", "JSESSIONID=" + sessionId + "; " + CSRF_COOKIE + "=" + xsrf)
                    .header("X-XSRF-TOKEN", xsrf).build(), BodyHandlers.ofString());
        }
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

    private static HttpRequest.Builder withCsrf(HttpRequest.Builder request, String xsrf) {
        return request.header("Cookie", CSRF_COOKIE + "=" + xsrf).header("X-XSRF-TOKEN", xsrf);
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
