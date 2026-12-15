// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.WebApplicationContext;
import org.tbounsiar.kanop.api.service.OutgoingMail;

@RequiredArgsConstructor
public class OutgoingMailSteps {

    // No bean implements it: a provider of it answers null, like the mail sender of a server without spring.mail.host.
    private interface AbsentMailSender {
    }

    private final WebApplicationContext context;
    private final JdbcTemplate jdbc;

    private Object saved;

    @After
    public void restoreMail() {
        if (saved != null) {
            ReflectionTestUtils.setField(context.getBean(OutgoingMail.class), "sender", saved);
            saved = null;
        }
    }

    @Given("no mail server is configured")
    public void noMailServer() {
        OutgoingMail mail = context.getBean(OutgoingMail.class);
        if (saved == null) {
            saved = ReflectionTestUtils.getField(mail, "sender");
        }
        ReflectionTestUtils.setField(mail, "sender", context.getBeanProvider(AbsentMailSender.class));
    }

    @Then("the user {string} has no e-mail verification link")
    public void noVerificationLink(String username) {
        Integer links = jdbc.queryForObject("select count(*) from account_token t join app_user u on u.id = t.user_id"
                + " where u.username = ? and t.purpose = 'EMAIL_VERIFICATION'", Integer.class, username);
        assertThat(links).isZero();
    }
}
