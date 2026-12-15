// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.RegistrationConfirmRequest;
import org.tbounsiar.kanop.api.dto.RegistrationResendRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AccountToken.Purpose;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.config.KanopProperties;

/** The link that activates a self-registered account, mailed to its address. */
@Service
@RequiredArgsConstructor
public class EmailVerificationService {

    private final UserRepository userRepository;
    private final AccountTokens tokens;
    private final AccountNotifier notifier;
    private final OutgoingMail mail;
    private final KanopProperties properties;

    @PreAuthorize("permitAll()")
    @Transactional
    public void confirm(RegistrationConfirmRequest request) {
        User user = tokens.redeem(request.token(), Purpose.EMAIL_VERIFICATION)
                .flatMap(userRepository::findById)
                .filter(User::isEnabled)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_VERIFICATION_TOKEN));
        user.setRegistrationPending(false);
    }

    // Same answer for an unknown address, an active account and a pending one: only the last gets a mail, after the
    // commit, so the answer takes the same time.
    @PreAuthorize("permitAll()")
    @Transactional
    public void resend(RegistrationResendRequest request) {
        userRepository.findByEmail(request.email().trim().toLowerCase(Locale.ROOT))
                .filter(user -> user.isRegistrationPending() && user.isEnabled() && mail.configured())
                .ifPresent(this::sendLink);
    }

    void sendLink(User user) {
        KanopProperties.EmailVerification settings = properties.auth().emailVerification();
        tokens.issue(user.getId(), Purpose.EMAIL_VERIFICATION, settings.ttl(), settings.maxRequestsPerHour())
                .ifPresent(secret -> notifier.sendVerificationLink(user, secret, settings.ttl()));
    }
}
