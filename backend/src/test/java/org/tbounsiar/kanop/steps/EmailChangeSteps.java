// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.support.CapturingMailSender;

@RequiredArgsConstructor
public class EmailChangeSteps {

    private static final String PAGE = "/confirm-email";

    private final CapturingMailSender mail;
    private final JdbcTemplate jdbc;
    private final ApiSteps apiSteps;
    private final UserRepository userRepository;
    // Links sent before the mailbox was emptied, so that they can still be followed.
    private final List<SimpleMailMessage> earlierLinks = new ArrayList<>();

    @Given("the user {string} asked to change the e-mail to {string}")
    public void askedToChange(String username, String email) throws Exception {
        User user = user(username);
        apiSteps.callWithBody("PUT", "/api/v1/me", """
                {"email": "%s", "firstName": "%s", "lastName": "%s", "currentPassword": "%s"}
                """.formatted(email, user.getFirstName(), user.getLastName(), UserSteps.DEFAULT_PASSWORD));
        apiSteps.responseStatus(200);
    }

    @When("the client confirms the e-mail change with the emailed link")
    public void confirmLast() throws Exception {
        confirmWith(CapturingMailSender.linkToken(changeLinks().getLast(), PAGE));
    }

    @When("the client confirms the e-mail change with the first emailed link")
    public void confirmFirst() throws Exception {
        confirmWith(CapturingMailSender.linkToken(changeLinks().getFirst(), PAGE));
    }

    @When("the client posts the e-mail change link to the registration confirmation")
    public void postToRegistration() throws Exception {
        String token = CapturingMailSender.linkToken(changeLinks().getLast(), PAGE);
        apiSteps.callWithBody("POST", "/api/v1/auth/registration/confirm", "{\"token\": \"" + token + "\"}");
    }

    @Given("all e-mail change links are expired")
    public void expire() {
        jdbc.update("update account_token set expires_at = ? where purpose = 'EMAIL_CHANGE'",
                Timestamp.from(Instant.now().minusSeconds(60)));
    }

    @Given("the emails sent so far are forgotten")
    public void forget() {
        earlierLinks.addAll(sentLinks());
        mail.clear();
    }

    @Then("{int} emails were sent to the address {string}")
    public void sentTo(int count, String address) {
        mail.awaitDelivery();
        assertThat(mail.sent()).filteredOn(message -> List.of(message.getTo()).contains(address)).hasSize(count);
    }

    @Then("the user {string} has the pending email {string}")
    public void pending(String username, String email) {
        assertThat(user(username).getPendingEmail()).isEqualTo(email);
    }

    @Then("the user {string} has no pending email")
    public void noPending(String username) {
        assertThat(user(username).getPendingEmail()).isNull();
    }

    private void confirmWith(String token) throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/auth/email-change/confirm", "{\"token\": \"" + token + "\"}");
    }

    private List<SimpleMailMessage> changeLinks() {
        List<SimpleMailMessage> links = new ArrayList<>(earlierLinks);
        links.addAll(sentLinks());
        assertThat(links).as("e-mail change links").isNotEmpty();
        return links;
    }

    private List<SimpleMailMessage> sentLinks() {
        mail.awaitDelivery();
        return mail.sent().stream().filter(message -> message.getText().contains(PAGE + "?token=")).toList();
    }

    private User user(String username) {
        return userRepository.findByUsername(username).orElseThrow();
    }
}
