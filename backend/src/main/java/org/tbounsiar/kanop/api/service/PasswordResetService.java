// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.PasswordResetConfirmRequest;
import org.tbounsiar.kanop.api.dto.PasswordResetRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AccountToken.Purpose;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.AfterCommit;
import org.tbounsiar.kanop.config.KanopProperties;

@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private final UserRepository userRepository;
    private final AccountTokens tokens;
    private final UserAccounts accounts;
    private final KanopProperties properties;
    private final NotificationMailer mailer;
    private final PublicLinks links;

    // Same outcome whether or not the email belongs to an account, so the endpoint cannot enumerate users. The mail
    // leaves from the notification queue after the commit: waiting for the mail server here would make the answer
    // for an existing account measurably slower.
    @PreAuthorize("permitAll()")
    @Transactional
    public void request(PasswordResetRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        userRepository.findByEmail(email)
                .filter(user -> user.isEnabled() && user.getPasswordHash() != null)
                .ifPresent(this::issue);
    }

    @PreAuthorize("permitAll()")
    @Transactional
    public void confirm(PasswordResetConfirmRequest request) {
        User user = tokens.redeem(request.token(), Purpose.PASSWORD_RESET)
                .flatMap(userRepository::findById)
                .filter(User::isEnabled)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_RESET_TOKEN));
        accounts.resetPassword(user, request.newPassword());
    }

    private void issue(User user) {
        KanopProperties.PasswordReset settings = properties.auth().passwordReset();
        tokens.issue(user.getId(), Purpose.PASSWORD_RESET, settings.ttl(), settings.maxRequestsPerHour())
                .ifPresent(secret -> {
                    String text = "Hello " + user.getFirstName() + ",\n\n"
                            + "Use the link below to choose a new password. It expires in "
                            + settings.ttl().toMinutes() + " minutes and works once.\n\n"
                            + links.page("/reset-password?token=" + secret) + "\n\n"
                            + "If you did not ask for this, ignore this message.\n";
                    NotificationMail mail = new NotificationMail(user.getId(), user.getEmail(), "Password reset", text);
                    AfterCommit.run(() -> mailer.send(mail));
                });
    }
}
