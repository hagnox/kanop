// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.tbounsiar.kanop.api.event.EmailChangedEvent;
import org.tbounsiar.kanop.api.event.RegistrationAttemptedEvent;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.AfterCommit;
import org.tbounsiar.kanop.auth.external.ExternalIdentityService;

// Notices about the account sent to its mailbox, in the user's language, after the commit: a refused or rolled back
// change sends nothing. Placeholder addresses of SSO accounts cannot receive mail.
@Component
@RequiredArgsConstructor
public class AccountNotifier {

    private final UserRepository userRepository;
    private final NotificationMailer mailer;
    private final MessageSource messages;
    private final BrandedMail branding;
    private final PublicLinks links;

    // Whoever reads the previous mailbox learns that the account now answers to another address, so a change made
    // with a stolen session or by an administrator does not go unnoticed.
    @TransactionalEventListener(fallbackExecution = true)
    public void onEmailChanged(EmailChangedEvent event) {
        userRepository.findById(event.userId()).ifPresent(user -> send(user, event.previousEmail(),
                "account.emailChanged", user.getFirstName(), user.getUsername(), user.getEmail(),
                branding.productName()));
    }

    // The registration answer does not tell that the address is taken: its owner learns it here.
    @TransactionalEventListener(fallbackExecution = true)
    public void onRegistrationAttempted(RegistrationAttemptedEvent event) {
        userRepository.findById(event.userId()).ifPresent(user -> send(user, user.getEmail(),
                "account.registrationAttempt", user.getFirstName(), user.getUsername(),
                links.page("/forgot-password"), branding.productName()));
    }

    // The link that activates a self-registered account, sent once the registration (or the request for a new
    // link) is committed.
    void sendVerificationLink(User user, String secret, Duration ttl) {
        String link = links.page("/verify-email?token=" + secret);
        AfterCommit.run(() -> send(user, user.getEmail(), "account.verifyEmail", user.getFirstName(), link,
                ttl.toHours(), branding.productName()));
    }

    // To the requested address, which applies once this link is followed.
    void sendEmailChangeLink(User user, String secret, Duration ttl) {
        String to = user.getPendingEmail();
        String link = links.page("/confirm-email?token=" + secret);
        AfterCommit.run(() -> send(user, to, "account.confirmEmailChange", user.getFirstName(), user.getUsername(),
                link, ttl.toHours(), branding.productName()));
    }

    // To the address in use, before anything changes: its reader can still cancel a change they did not ask for.
    void sendEmailChangeRequested(User user) {
        String to = user.getEmail();
        String requested = user.getPendingEmail();
        AfterCommit.run(() -> send(user, to, "account.emailChangeRequested", user.getFirstName(),
                user.getUsername(), requested, branding.productName()));
    }

    // To the other active administrators, after the commit: granting the right gives full control of the instance,
    // so a grant made with a stolen session or token does not go unnoticed.
    void sendAdministratorRightChanged(List<User> administrators, User actor, User target, boolean granted,
                                       Instant at) {
        String key = granted ? "account.administratorGranted" : "account.administratorRevoked";
        String link = links.page("/settings/admin/users");
        String when = at.truncatedTo(ChronoUnit.SECONDS).toString();
        String actorName = actor.getUsername();
        String targetName = target.getUsername();
        AfterCommit.run(() -> administrators.forEach(admin -> send(admin, admin.getEmail(), key,
                admin.getFirstName(), actorName, targetName, branding.productName(), when, link)));
    }

    // To an address that may have no account yet, in the inviter's language; mailKey names the project or team form.
    void sendInvitation(User inviter, String to, String mailKey, String targetName, String role, String link,
                        long days) {
        Locale locale = Locale.forLanguageTag(inviter.getLanguage());
        String inviterName = inviter.getFirstName() + " " + inviter.getLastName();
        String roleLabel = messages.getMessage("invitation.role." + role, null, role, locale);
        AfterCommit.run(() -> send(inviter, to, mailKey, inviterName, targetName, roleLabel, link, days,
                branding.productName()));
    }

    private void send(User user, String to, String key, Object... arguments) {
        if (to.endsWith(ExternalIdentityService.PLACEHOLDER_EMAIL_DOMAIN)) {
            return;
        }
        Locale locale = Locale.forLanguageTag(user.getLanguage());
        mailer.send(new NotificationMail(user.getId(), to, messages.getMessage(key + ".subject", null, locale),
                messages.getMessage(key + ".text", arguments, locale)));
    }
}
