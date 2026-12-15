// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.PendingAccounts;
import org.tbounsiar.kanop.support.TestClock;

@RequiredArgsConstructor
public class PendingAccountSteps {

    private final ApiSteps apiSteps;
    private final UserRepository userRepository;
    private final PendingAccounts pendingAccounts;
    private final TestClock clock;
    private final JdbcTemplate jdbc;
    private final Map<String, Long> registeredIds = new HashMap<>();

    @Given("the visitor {string} registered with the password {string}")
    public void registered(String username, String password) throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/auth/register", """
                {"username": "%s", "email": "%s@example.org", "password": "%s", "firstName": "New", "lastName": "Comer"}
                """.formatted(username, username, password));
        apiSteps.responseStatus(202);
        User user = user(username);
        assertThat(user.isRegistrationPending()).isTrue();
        registeredIds.put(username, user.getId());
    }

    @When("{int} days pass")
    public void daysPass(int days) {
        clock.advance(Duration.ofDays(days));
    }

    @When("the expired pending accounts are deleted")
    public void deleteExpired() {
        pendingAccounts.deleteExpired();
    }

    @Then("the user {string} does not exist")
    public void doesNotExist(String username) {
        assertThat(userRepository.findByUsername(username)).isEmpty();
    }

    @Then("no account link of {string} is left")
    public void noLinkLeft(String username) {
        assertThat(jdbc.queryForObject("select count(*) from account_token where user_id = ?", Integer.class,
                registeredIds.get(username))).isZero();
    }

    @Then("the user {string} is still pending")
    public void stillPending(String username) {
        assertThat(user(username).isRegistrationPending()).isTrue();
    }

    @Then("the user {string} is no longer pending")
    public void noLongerPending(String username) {
        assertThat(user(username).isRegistrationPending()).isFalse();
    }

    private User user(String username) {
        return userRepository.findByUsername(username).orElseThrow();
    }
}
