// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.tbounsiar.kanop.support.CapturingMailSender;

@RequiredArgsConstructor
public class PasswordResetSteps {

    private final CapturingMailSender mail;
    private final JdbcTemplate jdbc;
    private final ApiSteps apiSteps;

    @Before
    public void clearMailbox() {
        mail.clear();
    }

    @Given("the mail server holds every message")
    public void holdMail() {
        mail.hold();
    }

    @When("the mail server releases the messages")
    public void releaseMail() {
        mail.release();
    }

    @Given("all password reset tokens are expired")
    public void expireTokens() {
        jdbc.update("update account_token set expires_at = ? where purpose = 'PASSWORD_RESET'",
                java.sql.Timestamp.from(Instant.now().minusSeconds(60)));
    }

    @When("the client confirms the password reset with the emailed token and password {string}")
    public void confirm(String password) throws Exception {
        confirmWith(lastToken(), password);
    }

    @When("the client confirms the password reset with the first emailed token and password {string}")
    public void confirmFirst(String password) throws Exception {
        mail.awaitDelivery();
        confirmWith(tokenOf(mail.sent().get(0)), password);
    }

    @When("the client confirms the password reset with the token {string} and password {string}")
    public void confirmWith(String token, String password) throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/auth/password-reset/confirm",
                "{\"token\": \"" + token + "\", \"newPassword\": \"" + password + "\"}");
    }

    @Then("{int} emails were sent")
    public void emailsSent(int count) {
        mail.awaitDelivery();
        assertThat(mail.sent()).hasSize(count);
    }

    @Then("no email has been sent yet")
    public void noEmailYet() {
        assertThat(mail.sent()).isEmpty();
    }

    @Then("the last email is addressed to {string} and links to the reset page")
    public void lastEmail(String address) {
        mail.awaitDelivery();
        SimpleMailMessage message = mail.sent().get(mail.sent().size() - 1);
        assertThat(message.getTo()).containsExactly(address);
        assertThat(message.getText()).contains("http://localhost:8080/reset-password?token=");
    }

    @Then("the password reset tokens are stored hashed")
    public void storedHashed() {
        String token = lastToken();
        Integer clear = jdbc.queryForObject("select count(*) from account_token where token_hash = ?",
                Integer.class, token);
        assertThat(clear).isZero();
    }

    private String lastToken() {
        mail.awaitDelivery();
        return tokenOf(mail.sent().get(mail.sent().size() - 1));
    }

    private static String tokenOf(SimpleMailMessage message) {
        return CapturingMailSender.linkToken(message, "/reset-password");
    }
}
