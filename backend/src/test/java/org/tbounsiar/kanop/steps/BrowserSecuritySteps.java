// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.DefaultCsrfToken;
import org.springframework.security.test.web.support.WebTestUtils;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.util.HtmlUtils;
import org.tbounsiar.kanop.config.security.BrowserCsrf;
import org.tbounsiar.kanop.context.Context;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The CSRF token as a browser (or an attacker who planted a cookie) sends it, without spring-security-test's
 * {@code csrf()}, and the content security policy of server-rendered pages.
 */
@RequiredArgsConstructor
public class BrowserSecuritySteps {

    private static final Pattern SCRIPT = Pattern.compile("<script([^>]*)>(.*?)</script>", Pattern.DOTALL);
    private static final Pattern NONCE = Pattern.compile("nonce=\"([^\"]+)\"");
    private static final Pattern EVENT_HANDLER = Pattern.compile("\\son[a-z]+=\"([^\"]*)\"");

    private final Context context;
    private final WebApplicationContext applicationContext;

    private String token;
    private final List<String> sentCookies = new ArrayList<>();
    private final List<String> sentHeaders = new ArrayList<>();

    // spring-security-test's csrf() swaps the token repository of the CSRF filter for the rest of the run: these
    // scenarios put back the one the application runs with and send the token as a browser does.
    @Before("@browser-csrf")
    public void useApplicationTokenRepository() {
        MockHttpServletRequest request = new MockHttpServletRequest(applicationContext.getServletContext(), "POST",
                "/api/v1/auth/login");
        WebTestUtils.setCsrfTokenRepository(request, BrowserCsrf.tokenRepository());
        context.setCsrfEnabled(false);
    }

    @Given("the client uses the CSRF token {string}")
    public void useToken(String value) {
        token = value;
    }

    @Given("the client sends the CSRF token in the cookie {string}")
    public void sendInCookie(String name) {
        context.getCookies().add(new Cookie(name, token));
        sentCookies.add(name);
    }

    @Given("the client sends the CSRF token in the header {string}")
    public void sendInHeader(String name) {
        context.getHeaders().put(name, token);
        sentHeaders.add(name);
    }

    // Masked as Spring Security masks the token it renders in a form, which its request parameter resolver unmasks.
    @Given("the client sends the {word} CSRF token as the form parameter {string}")
    public void sendAsParameter(String form, String name) {
        context.getParameters().put(name, switch (form) {
            case "raw" -> token;
            case "masked" -> masked(token);
            default -> throw new IllegalArgumentException("raw or masked, not " + form);
        });
    }

    @Given("the client stops sending the CSRF token")
    public void stopSending() {
        context.getCookies().removeIf(cookie -> sentCookies.contains(cookie.getName()));
        sentHeaders.forEach(context.getHeaders()::remove);
        context.getParameters().clear();
    }

    @Then("the response sets the CSRF cookie {string} for the path {string}, Secure, without domain and readable by scripts")
    public void csrfCookie(String name, String path) {
        // A login answer first clears the previous token, then sets the new one.
        Cookie cookie = Arrays.stream(response().getCookies()).filter(sent -> sent.getName().equals(name))
                .reduce((first, last) -> last).orElse(null);
        assertThat(cookie).as("cookie %s in %s", name, response().getHeaders("Set-Cookie")).isNotNull();
        assertThat(cookie.getValue()).isNotBlank();
        assertThat(cookie.getPath()).isEqualTo(path);
        assertThat(cookie.getSecure()).as("Secure").isTrue();
        assertThat(cookie.getDomain()).as("Domain").isNull();
        assertThat(cookie.isHttpOnly()).as("HttpOnly").isFalse();
    }

    @Then("the response sets no cookie {string}")
    public void noCookie(String name) {
        assertThat(response().getCookie(name)).as("cookie %s", name).isNull();
    }

    // Pins the server-rendered pages of Spring Security against the policy they are served with: an upgrade
    // that changes an inline script or handler fails here instead of leaving a dead button in the browser.
    @Then("every inline script and event handler of the page is allowed by its content security policy")
    public void inlineCodeAllowed() throws Exception {
        String page = response().getContentAsString();
        List<String> scriptSources = scriptSources(response().getHeader("Content-Security-Policy"));
        Matcher script = SCRIPT.matcher(page);
        int checked = 0;
        while (script.find()) {
            String attributes = script.group(1);
            if (attributes.contains("src=")) {
                continue;
            }
            Matcher nonce = NONCE.matcher(attributes);
            String allowedBy = nonce.find() ? "'nonce-" + nonce.group(1) + "'" : hash(script.group(2));
            assertThat(scriptSources).as("script-src for the inline script %s", script.group(2)).contains(allowedBy);
            checked++;
        }
        Matcher handler = EVENT_HANDLER.matcher(page);
        while (handler.find()) {
            String code = HtmlUtils.htmlUnescape(handler.group(1));
            assertThat(scriptSources).as("script-src for the event handler %s", code)
                    .contains("'unsafe-hashes'", hash(code));
            checked++;
        }
        assertThat(checked).as("inline scripts and handlers on the page").isPositive();
    }

    private MockHttpServletResponse response() {
        return context.getResult().andReturn().getResponse();
    }

    private static List<String> scriptSources(String policy) {
        assertThat(policy).as("Content-Security-Policy").isNotBlank();
        return Arrays.stream(policy.split(";"))
                .map(String::trim)
                .filter(directive -> directive.startsWith("script-src "))
                .findFirst()
                .map(directive -> List.of(directive.substring("script-src ".length()).split(" ")))
                .orElseThrow(() -> new AssertionError("no script-src in " + policy));
    }

    private static String hash(String code) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(code.getBytes(StandardCharsets.UTF_8));
        return "'sha256-" + Base64.getEncoder().encodeToString(digest) + "'";
    }

    private static String masked(String value) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        new XorCsrfTokenRequestAttributeHandler().handle(request, new MockHttpServletResponse(),
                () -> new DefaultCsrfToken("X-XSRF-TOKEN", "_csrf", value));
        return ((CsrfToken) request.getAttribute(CsrfToken.class.getName())).getToken();
    }
}
