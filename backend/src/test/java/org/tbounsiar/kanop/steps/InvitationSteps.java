// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.tbounsiar.kanop.context.Context;
import org.tbounsiar.kanop.support.CapturingMailSender;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class InvitationSteps {

    private static final String PAGE = "/register";
    private static final Pattern LINK_TOKEN = Pattern.compile("/register\\?token=([A-Za-z0-9_-]+)$");

    private final CapturingMailSender mail;
    private final JdbcTemplate jdbc;
    private final ApiSteps apiSteps;
    private final Context context;

    private String token;

    @Then("the client keeps the invitation link mailed to {string}")
    public void keepMailedLink(String address) {
        token = CapturingMailSender.linkToken(lastMailTo(address), PAGE);
    }

    @Then("the client keeps the invitation link of the response")
    public void keepResponseLink() throws Exception {
        String link = JsonPath.read(context.getResult().andReturn().getResponse().getContentAsString(), "$.link");
        Matcher matcher = LINK_TOKEN.matcher(link);
        assertThat(matcher.find()).as("invitation link %s", link).isTrue();
        token = matcher.group(1);
    }

    @When("the client registers {string} with the address {string} and the kept invitation link")
    public void register(String username, String email) throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/auth/register", "{\"username\": \"" + username + "\", \"email\": \""
                + email + "\", \"password\": \"a-long-enough-secret\", \"firstName\": \"New\", \"lastName\": \"Member\","
                + " \"invitationToken\": \"" + token + "\"}");
    }

    @When("the client looks up the kept invitation link")
    public void lookUp() throws Exception {
        apiSteps.callWithBody("POST", "/api/v1/auth/invitation", "{\"token\": \"" + token + "\"}");
    }

    @Given("{string} has sent {int} invitations in the last hour")
    public void sent(String username, int count) {
        Long userId = jdbc.queryForObject("select id from app_user where username = ?", Long.class, username);
        for (int index = 0; index < count; index++) {
            jdbc.update("insert into invitation_send (user_id, sent_at) values (?, ?)", userId,
                    Timestamp.from(Instant.now().minusSeconds(60)));
        }
    }

    @Given("the invitation of {string} has expired")
    public void expire(String email) {
        jdbc.update("update invitation set expires_at = ? where email = ?",
                Timestamp.from(Instant.now().minusSeconds(60)), email);
    }

    @Then("{int} invitation(s) of {string} is/are pending")
    public void pending(int count, String email) {
        assertThat(jdbc.queryForObject("select count(*) from invitation where email = ?", Integer.class, email))
                .isEqualTo(count);
    }

    @Then("the invitation links are stored hashed")
    public void storedHashed() {
        assertThat(jdbc.queryForObject("select count(*) from invitation where token_hash = ?", Integer.class, token))
                .isZero();
    }

    @Then("{string} holds the project role {word} in {string}")
    public void holdsProjectRole(String username, String role, String key) {
        assertThat(jdbc.queryForList("select m.role from project_member m join project p on p.id = m.project_id"
                + " join app_user u on u.id = m.user_id where p.pkey = ? and u.username = ?", String.class, key,
                username)).contains(role);
    }

    @Then("{string} holds no project role in {string}")
    public void holdsNoProjectRole(String username, String key) {
        assertThat(jdbc.queryForList("select m.role from project_member m join project p on p.id = m.project_id"
                + " join app_user u on u.id = m.user_id where p.pkey = ? and u.username = ?", String.class, key,
                username)).isEmpty();
    }

    @Then("{string} holds the team role {word} in {string}")
    public void holdsTeamRole(String username, String role, String team) {
        assertThat(jdbc.queryForList("select m.role from team_member m join team t on t.id = m.team_id"
                + " join app_user u on u.id = m.user_id where t.name = ? and u.username = ?", String.class, team,
                username)).containsExactly(role);
    }

    private SimpleMailMessage lastMailTo(String address) {
        mail.awaitDelivery();
        return mail.sent().stream()
                .filter(message -> message.getTo() != null && message.getTo()[0].equals(address))
                .reduce((first, second) -> second)
                .orElseThrow(() -> new AssertionError("no mail to " + address));
    }
}
