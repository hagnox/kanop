// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.datatable.DataTable;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import jakarta.servlet.ServletException;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.internal.LoginAccounts;
import org.tbounsiar.kanop.auth.internal.LoginThrottle;
import org.tbounsiar.kanop.common.net.ClientAddress;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.CountingPasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@RequiredArgsConstructor
public class UserSteps {

    public static final String DEFAULT_PASSWORD = "correct-horse-battery";
    private static final String WRONG_PASSWORD = "wrong-password-value";
    private static final int LOGIN_TIMEOUT_SECONDS = 60;
    private static final String MOCK_MVC_ADDRESS = "127.0.0.1";

    private final Context context;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final LoginAccounts loginAccounts;
    private final TransactionTemplate transactions;
    private final KanopProperties properties;
    private final CountingPasswordEncoder hashes;
    private final LoginThrottle loginThrottle;
    private final SessionRegistry sessionRegistry;

    private final List<LoginAnswer> simultaneousLogins = new ArrayList<>();
    private final Map<String, MockHttpSession> browserSessions = new HashMap<>();
    private final Map<String, String> browserSessionIdsAtLogin = new HashMap<>();
    private Instant simultaneousLoginsStartedAt;

    private record LoginAnswer(String password, int status, String error) {
    }

    @Given("the user {string} exists")
    public void userExists(String username) {
        create(username, "Test", "User", false);
    }

    @Given("the user {string} exists with first name {string} and last name {string}")
    public void userExistsWithNames(String username, String firstName, String lastName) {
        create(username, firstName, lastName, false);
    }

    @Given("the administrator {string} exists")
    public void administratorExists(String username) {
        create(username, "Admin", "User", true);
    }

    @Given("the user {string} is disabled")
    public void userDisabled(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        user.setEnabled(false);
        userRepository.save(user);
    }

    // Like an edit in the database, which the admin API refuses for an account that cannot sign in.
    @Given("the user {string} is made an administrator in the database")
    public void userPromoted(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        user.setAdmin(true);
        userRepository.save(user);
    }

    // Like an edit in the database: no event, and the user's sessions are left alone (unlike the admin API).
    @Given("the user {string} is no longer an administrator")
    public void userDemoted(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        user.setAdmin(false);
        userRepository.save(user);
    }

    @Given("the client is logged in as {string}")
    public void loggedInAs(String username) {
        context.setAuth(user(loginAccounts.loadUserByUsername(username)));
    }

    @When("the client logs in as {string} with password {string}")
    public void logsIn(String username, String password) throws Exception {
        MockHttpServletRequestBuilder builder = loginRequest(username, password, context.getRemoteAddress());
        if (context.getSession() != null) {
            builder.session(context.getSession());
        }
        context.setResult(context.getMockMvc().perform(builder));
        MockHttpSession session = (MockHttpSession) context.getResult().andReturn().getRequest().getSession(false);
        context.setSession(session == null || session.isInvalid() ? null : session);
    }

    // A named session stands for another browser: a fresh form login, registered like any browser session.
    @Given("the client logs in as {string} in the browser session {string}")
    public void logsInBrowserSession(String username, String name) throws Exception {
        context.setAuth(null);
        context.setSession(null);
        logsIn(username, DEFAULT_PASSWORD);
        context.getResult().andExpect(status().isOk());
        browserSessions.put(name, context.getSession());
        browserSessionIdsAtLogin.put(name, context.getSession().getId());
    }

    // A browser sends its session cookie and no bearer token.
    @Given("the client uses the browser session {string}")
    public void useBrowserSession(String name) {
        assertThat(browserSessions).as("browser sessions").containsKey(name);
        context.setAuth(null);
        context.getHeaders().remove("Authorization");
        context.setSession(browserSessions.get(name));
    }

    // MockMvc finds a session by its object, not by its cookie: a copy of the old cookie is checked over HTTP in
    // ProductionProfileTest. Here the id must have changed, and the registry must know the new one.
    @Then("the browser session {string} has a new id known to the session registry")
    public void browserSessionRenewed(String name) {
        String before = browserSessionIdsAtLogin.get(name);
        String now = browserSessions.get(name).getId();
        assertThat(now).as("session id after the change").isNotEqualTo(before);
        assertThat(sessionRegistry.getSessionInformation(before)).as("old id in the registry").isNull();
        assertThat(sessionRegistry.getSessionInformation(now)).as("new id in the registry").isNotNull();
    }

    // As many failed sign-ins as the lockout allows, from the client's address.
    @Given("the user {string} is locked")
    public void locked(String username) throws Exception {
        lockedFrom(username, context.getRemoteAddress());
    }

    @Given("the sign-ins of {string} are locked from the address {string}")
    public void lockedFrom(String username, String address) throws Exception {
        for (int attempt = 0; attempt < properties.auth().lockout().maxAttempts(); attempt++) {
            context.getMockMvc().perform(loginRequest(username, WRONG_PASSWORD, address));
        }
    }

    @Given("the sign-ins of {string} are locked from the addresses {string}")
    public void lockedFromEach(String username, String addresses) throws Exception {
        for (String address : addresses.split(",")) {
            lockedFrom(username, address.trim());
        }
    }

    @Given("the user {string} signed in from the address {string}")
    public void signedInFrom(String username, String address) throws Exception {
        context.getMockMvc().perform(loginRequest(username, DEFAULT_PASSWORD, address)).andExpect(status().isOk());
    }

    @When("the client logs in with a wrong password as {int} unknown users")
    public void unknownUsersFail(int count) throws Exception {
        for (int index = 1; index <= count; index++) {
            context.getMockMvc().perform(loginRequest("ghost" + index, WRONG_PASSWORD, context.getRemoteAddress()));
        }
    }

    @Then("no user {string} exists")
    public void noUser(String username) {
        assertThat(userRepository.findByUsername(username)).isEmpty();
    }

    @Given("password hashing is counted")
    public void countHashes() {
        hashes.reset();
    }

    @Then("the server computed {int} password hash(es)")
    public void hashesComputed(int expected) {
        assertThat(hashes.hashes()).isEqualTo(expected);
    }

    @When("{int} clients log in as {string} with password {string} at the same time")
    public void logInSimultaneously(int count, String username, String password) throws Exception {
        runSimultaneously(username, Collections.nCopies(count, password));
    }

    @When("these logins of {string} are sent at the same time")
    public void sendLoginsSimultaneously(String username, DataTable logins) throws Exception {
        List<String> passwords = new ArrayList<>();
        for (Map<String, String> row : logins.asMaps()) {
            passwords.addAll(Collections.nCopies(Integer.parseInt(row.get("count")), row.get("password")));
        }
        runSimultaneously(username, passwords);
    }

    // Stands for an admin or profile edit: its transaction loads the account, then a login of the same account
    // commits before the edit is flushed.
    @When("an edit of {string} that loaded the account before a login changes the email to {string}")
    public void editAcrossLogin(String username, String email) {
        MockMvc mockMvc = context.getMockMvc();
        transactions.executeWithoutResult(status -> {
            User user = userRepository.findByUsername(username).orElseThrow();
            assertThat(loginInOtherThread(mockMvc, username, DEFAULT_PASSWORD).status()).isEqualTo(200);
            user.setEmail(email);
        });
    }

    @Then("the user {string} has a last login time")
    public void hasLastLogin(String username) {
        assertThat(userRepository.findByUsername(username).orElseThrow().getLastLoginAt()).isNotNull();
    }

    @Then("every simultaneous login answers {int}")
    public void everySimultaneousLoginAnswers(int expected) {
        assertThat(simultaneousLogins).as(describeSimultaneousLogins())
                .isNotEmpty()
                .extracting(LoginAnswer::status).containsOnly(expected);
    }

    @Then("{int} simultaneous logins answer {int}")
    public void simultaneousLoginsAnswer(int count, int expected) {
        assertThat(simultaneousLogins).as(describeSimultaneousLogins())
                .filteredOn(answer -> answer.status() == expected)
                .hasSize(count);
    }

    @Then("every simultaneous login with password {string} answers {int}")
    public void everySimultaneousLoginWithPasswordAnswers(String password, int expected) {
        assertThat(simultaneousLogins).as(describeSimultaneousLogins())
                .filteredOn(answer -> answer.password().equals(password))
                .isNotEmpty()
                .extracting(LoginAnswer::status).containsOnly(expected);
    }

    @Then("the last login time of {string} is recorded")
    public void lastLoginRecorded(String username) {
        User user = userRepository.findByUsername(username).orElseThrow();
        assertThat(user.getLastLoginAt()).isNotNull()
                .isAfterOrEqualTo(simultaneousLoginsStartedAt.truncatedTo(ChronoUnit.MILLIS));
    }

    // The failures counted for the username from the client's address.
    @Then("the failed login counter of {string} is {int}")
    public void failedLoginCounter(String username, int expected) {
        String address = context.getRemoteAddress() == null ? MOCK_MVC_ADDRESS : context.getRemoteAddress();
        assertThat(loginThrottle.failures(username, ClientAddress.network(address))).isEqualTo(expected);
    }

    // MockMvc can run requests from several threads: each perform builds its own request, response and filter
    // chain, and the security context holders are per thread. All requests start together on a barrier, so the
    // logins overlap in the database like simultaneous browser or CLI logins.
    private void runSimultaneously(String username, List<String> passwords) throws Exception {
        MockMvc mockMvc = context.getMockMvc();
        String address = context.getRemoteAddress();
        CyclicBarrier start = new CyclicBarrier(passwords.size());
        simultaneousLogins.clear();
        simultaneousLoginsStartedAt = Instant.now();
        try (ExecutorService executor = Executors.newFixedThreadPool(passwords.size())) {
            List<Future<LoginAnswer>> answers = passwords.stream()
                    .map(password -> executor.submit(() -> {
                        start.await(LOGIN_TIMEOUT_SECONDS, TimeUnit.SECONDS);
                        return login(mockMvc, username, password, address);
                    }))
                    .toList();
            for (Future<LoginAnswer> answer : answers) {
                simultaneousLogins.add(answer.get(LOGIN_TIMEOUT_SECONDS, TimeUnit.SECONDS));
            }
        }
    }

    // In its own thread, hence its own transaction: it commits while the caller's transaction is still open.
    private static LoginAnswer loginInOtherThread(MockMvc mockMvc, String username, String password) {
        try (ExecutorService executor = Executors.newSingleThreadExecutor()) {
            return executor.submit(() -> login(mockMvc, username, password, null))
                    .get(LOGIN_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(exception);
        } catch (ExecutionException | TimeoutException exception) {
            throw new IllegalStateException(exception);
        }
    }

    // MockMvc has no servlet container: an exception that escapes the filter chain is thrown by perform.
    private static LoginAnswer login(MockMvc mockMvc, String username, String password, String address) {
        try {
            int status = mockMvc.perform(loginRequest(username, password, address)).andReturn().getResponse()
                    .getStatus();
            return new LoginAnswer(password, status, null);
        } catch (Exception exception) {
            Throwable error = exception instanceof ServletException && exception.getCause() != null
                    ? exception.getCause() : exception;
            return new LoginAnswer(password, 500, error.getClass().getSimpleName());
        }
    }

    private String describeSimultaneousLogins() {
        Map<String, Integer> counts = new TreeMap<>();
        simultaneousLogins.forEach(answer -> counts.merge(answer.status()
                + (answer.error() == null ? "" : " " + answer.error()), 1, Integer::sum));
        return simultaneousLogins.size() + " simultaneous logins, answers " + counts;
    }

    // address: the client address the server sees, null for MockMvc's default.
    private static MockHttpServletRequestBuilder loginRequest(String username, String password, String address) {
        MockHttpServletRequestBuilder builder = request(HttpMethod.POST, "/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .param("username", username)
                .param("password", password)
                .with(csrf().asHeader());
        if (address != null) {
            builder.with(request -> {
                request.setRemoteAddr(address);
                return request;
            });
        }
        return builder;
    }

    private void create(String username, String firstName, String lastName, boolean admin) {
        User user = new User();
        user.setUsername(username.toLowerCase(Locale.ROOT));
        user.setEmail(username.toLowerCase(Locale.ROOT) + "@example.org");
        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setAdmin(admin);
        user.setPasswordHash(passwordEncoder.encode(DEFAULT_PASSWORD));
        userRepository.save(user);
    }
}
