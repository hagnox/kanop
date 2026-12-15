// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.Before;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.When;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.tbounsiar.kanop.support.CapturingMailSender;
import org.tbounsiar.kanop.support.CountingPasswordEncoder;

@RequiredArgsConstructor
public class EmailVerificationSteps {

    private static final String PAGE = "/verify-email";

    private final CapturingMailSender mail;
    private final JdbcTemplate jdbc;
    private final ApiSteps apiSteps;
    private final CountingPasswordEncoder passwordEncoder;

    @Before
    public void noEncodeHook() {
        passwordEncoder.beforeNextEncode(null);
    }

    @When("the client confirms the e-mail address with the emailed link")
    public void confirmLast() throws Exception {
        mail.awaitDelivery();
        confirmWith(CapturingMailSender.linkToken(mail.sent().getLast(), PAGE));
    }

    @When("the client confirms the e-mail address with the first emailed link")
    public void confirmFirst() throws Exception {
        mail.awaitDelivery();
        confirmWith(CapturingMailSender.linkToken(firstLink(), PAGE));
    }

    @When("the client confirms the e-mail address with the token {string}")
    public void confirmWith(String token) throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/auth/registration/confirm", "{\"token\": \"" + token + "\"}");
    }

    @When("the client asks {int} times for a new verification link for {string}")
    public void resend(int times, String email) throws Exception {
        for (int request = 0; request < times; request++) {
            apiSteps.callWithBody("POST", "/api/v1/auth/registration/resend", "{\"email\": \"" + email + "\"}");
        }
    }

    @Given("all e-mail verification links are expired")
    public void expire() {
        jdbc.update("update account_token set expires_at = ? where purpose = 'EMAIL_VERIFICATION'",
                Timestamp.from(Instant.now().minusSeconds(60)));
    }

    // Another registration commits the address after this one found it free and before its insert: the insert then
    // breaks the unique key, as two simultaneous registrations would. From another thread, so that the row is not
    // written in the transaction of the registration under test.
    @Given("the e-mail {string} is taken by another registration while the next one is checked")
    public void takenDuringTheCheck(String email) {
        passwordEncoder.beforeNextEncode(() -> CompletableFuture.runAsync(() -> jdbc.update("""
                insert into app_user (created_at, updated_at, username, email, first_name, last_name, language)
                values (current_timestamp, current_timestamp, 'winner', ?, 'Win', 'Ner', 'en')
                """, email)).join());
    }

    private SimpleMailMessage firstLink() {
        return mail.sent().stream().filter(message -> message.getText().contains(PAGE + "?token="))
                .findFirst().orElseThrow(() -> new AssertionError("no verification mail"));
    }
}
