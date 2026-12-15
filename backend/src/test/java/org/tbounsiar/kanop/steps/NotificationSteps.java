// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import static org.assertj.core.api.Assertions.assertThat;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import io.cucumber.java.en.When;
import jakarta.mail.Part;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimePart;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.List;
import javax.imageio.ImageIO;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.event.StoryStateChangedEvent;
import org.tbounsiar.kanop.api.model.StoryFollower;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.StoryFollowerRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.support.CapturingMailSender;

@RequiredArgsConstructor
public class NotificationSteps {

    private final CapturingMailSender mail;
    private final UserRepository userRepository;
    private final StoryRepository storyRepository;
    private final StoryFollowerRepository followerRepository;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transactions;
    private final JdbcTemplate jdbc;
    private final ApiSteps apiSteps;

    @Given("{string} already follows the story {string}")
    public void follows(String username, String story) {
        StoryFollower follower = new StoryFollower();
        follower.setStory(storyRepository.getReferenceById(storyId(story)));
        follower.setUser(user(username));
        followerRepository.save(follower);
    }

    @Given("the user {string} turned off email notifications")
    public void optedOut(String username) {
        User user = user(username);
        user.setEmailNotifications(false);
        userRepository.save(user);
    }

    @Given("the user {string} reads emails in {string}")
    public void language(String username, String language) {
        User user = user(username);
        user.setLanguage(language);
        userRepository.save(user);
    }

    @When("a transaction moves the story {string} from {word} to {word} and {word}")
    public void transaction(String story, String from, String to, String outcome) {
        Long id = storyId(story);
        Long projectId = jdbc.queryForObject("select project_id from story where id = ?", Long.class, id);
        transactions.executeWithoutResult(status -> {
            events.publishEvent(new StoryStateChangedEvent(id, projectId, StoryState.valueOf(from),
                    StoryState.valueOf(to), null, null));
            if (outcome.equals("rolls-back")) {
                status.setRollbackOnly();
            }
        });
    }

    @Then("{string} follows the story {string}")
    public void isFollowing(String username, String story) {
        assertThat(followerRepository.existsByStoryIdAndUserId(storyId(story), user(username).getId())).isTrue();
    }

    @Then("{string} does not follow the story {string}")
    public void isNotFollowing(String username, String story) {
        assertThat(followerRepository.existsByStoryIdAndUserId(storyId(story), user(username).getId())).isFalse();
    }

    @Then("no email was sent to {string}")
    public void noEmailTo(String username) {
        mail.awaitDelivery();
        assertThat(mailsTo(username)).isEmpty();
    }

    @Then("the email to {string} has the subject {string}")
    public void subject(String username, String subject) {
        assertThat(single(username).getSubject()).isEqualTo(subject);
    }

    @Then("the email to {string} contains {string}")
    public void contains(String username, String text) {
        assertThat(single(username).getText()).contains(apiSteps.resolve(text.replace("\\n", "\n")));
    }

    @Then("the emails come from {string}")
    public void from(String sender) {
        mail.awaitDelivery();
        assertThat(mail.sent()).isNotEmpty().allSatisfy(message -> assertThat(message.getFrom()).isEqualTo(sender));
    }

    @Then("the email to {string} is shorter than {int} characters")
    public void shorterThan(String username, int length) {
        assertThat(single(username).getText()).hasSizeLessThan(length);
    }

    @Then("the email to {string} does not contain {string}")
    public void doesNotContain(String username, String text) {
        assertThat(single(username).getText()).doesNotContain(text);
    }

    @Then("no email was sent to the address {string}")
    public void noEmailToAddress(String address) {
        mail.awaitDelivery();
        assertThat(mailsToAddress(address)).isEmpty();
    }

    @Then("the email to the address {string} has the subject {string}")
    public void subjectToAddress(String address, String subject) {
        assertThat(singleTo(address).getSubject()).isEqualTo(subject);
    }

    @Then("the email to the address {string} contains {string}")
    public void containsToAddress(String address, String text) {
        assertThat(singleTo(address).getText()).contains(text);
    }

    @Then("the email to the address {string} comes from {string}")
    public void fromToAddress(String address, String sender) {
        assertThat(singleTo(address).getFrom()).isEqualTo(sender);
    }

    @Then("the email to the address {string} shows the light logo inline")
    public void inlineLogo(String address) throws Exception {
        MimeMessage message = mail.mimeOf(singleTo(address));
        MimePart logo = CapturingMailSender.inlinePart(message, "brand-logo");
        assertThat(logo).as("inline logo").isNotNull();
        assertThat(logo.getDisposition()).isEqualTo(Part.INLINE);
        assertThat(logo.getDataHandler().getContentType()).isEqualTo("image/png");
        assertThat(CapturingMailSender.htmlText(message)).contains("<img src=\"cid:brand-logo\"");
    }

    @Then("the inline logo of the email to the address {string} fits in {int}x{int} pixels")
    public void inlineLogoSize(String address, int width, int height) throws Exception {
        MimePart logo = CapturingMailSender.inlinePart(mail.mimeOf(singleTo(address)), "brand-logo");
        assertThat(logo).as("inline logo").isNotNull();
        BufferedImage image;
        try (InputStream in = logo.getInputStream()) {
            image = ImageIO.read(in);
        }
        assertThat(image).as("inline logo image").isNotNull();
        assertThat(image.getWidth()).isLessThanOrEqualTo(width);
        assertThat(image.getHeight()).isLessThanOrEqualTo(height);
    }

    @Then("the email to the address {string} is smaller than {int} KB")
    public void mailSize(String address, int kilobytes) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        mail.mimeOf(singleTo(address)).writeTo(out);
        assertThat(out.size()).isLessThan(kilobytes * 1024);
    }

    @Then("the HTML of the email to {string} links {string}")
    public void htmlLinks(String username, String start) throws Exception {
        assertThat(html(username)).contains("<a href=\"" + start);
    }

    @Then("the HTML of the email to {string} does not link {string}")
    public void htmlDoesNotLink(String username, String start) throws Exception {
        assertThat(html(username)).doesNotContain("href=\"" + start);
    }

    @Then("the HTML of the email to {string} contains {string}")
    public void htmlContains(String username, String text) throws Exception {
        assertThat(html(username)).contains(text);
    }

    private String html(String username) throws Exception {
        String html = CapturingMailSender.htmlText(mail.mimeOf(single(username)));
        assertThat(html).as("HTML part").isNotNull();
        return html;
    }

    @Then("the email to the address {string} has no inline logo")
    public void noInlineLogo(String address) throws Exception {
        MimeMessage message = mail.mimeOf(singleTo(address));
        assertThat(CapturingMailSender.inlinePart(message, "brand-logo")).isNull();
        assertThat(CapturingMailSender.htmlText(message)).isNull();
    }

    private SimpleMailMessage single(String username) {
        return singleTo(user(username).getEmail());
    }

    private SimpleMailMessage singleTo(String address) {
        mail.awaitDelivery();
        List<SimpleMailMessage> messages = mailsToAddress(address);
        assertThat(messages).hasSize(1);
        return messages.getFirst();
    }

    private List<SimpleMailMessage> mailsTo(String username) {
        return mailsToAddress(user(username).getEmail());
    }

    private List<SimpleMailMessage> mailsToAddress(String address) {
        return mail.sent().stream().filter(message -> List.of(message.getTo()).contains(address)).toList();
    }

    private User user(String username) {
        return userRepository.findByUsername(username).orElseThrow();
    }

    private Long storyId(String name) {
        return jdbc.queryForObject("select min(id) from story where name = ?", Long.class, name);
    }
}
