// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.EmailChangeConfirmRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.RetryLaterException;
import org.tbounsiar.kanop.api.model.AccountToken.Purpose;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * A user's change of e-mail address: the new address is pending until the link mailed to it is followed, and the
 * account keeps its address until then. The address receives the password reset links, so nobody gets them for an
 * address they have not proven to read.
 */
@Service
@RequiredArgsConstructor
public class EmailChangeService {

    private static final String BROWSER_ONLY = "The e-mail can only be changed from a browser session";

    private final UserRepository userRepository;
    private final UserAccounts accounts;
    private final AccountTokens tokens;
    private final AccountNotifier notifier;
    private final KanopProperties properties;

    // Called once the caller proved the current password from a browser session, after every other change to the
    // user: revoking the earlier links flushes and clears the persistence context. A change asked for while another
    // one is pending replaces it: the earlier links stop working.
    void request(User user, String requestedEmail) {
        String email = UserAccounts.normalizedEmail(requestedEmail);
        accounts.requireFreeEmail(email);
        user.setPendingEmail(email);
        tokens.revokeAll(user.getId(), Purpose.EMAIL_CHANGE);
        sendLink(user);
        notifier.sendEmailChangeRequested(user);
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void resend() {
        User user = current();
        if (user.getPendingEmail() == null) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND, "No e-mail change is pending");
        }
        sendLink(user);
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void cancel() {
        accounts.dropEmailChange(current());
    }

    @PreAuthorize("permitAll()")
    @Transactional
    public void confirm(EmailChangeConfirmRequest request) {
        User user = tokens.redeem(request.token(), Purpose.EMAIL_CHANGE)
                .flatMap(userRepository::findById)
                .filter(candidate -> candidate.isEnabled() && candidate.getPendingEmail() != null)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_VERIFICATION_TOKEN));
        accounts.applyPendingEmail(user);
    }

    // Refused rather than silently skipped: the caller is signed in, and would otherwise wait for a mail that never
    // comes. The exception rolls the request back, earlier links included.
    private void sendLink(User user) {
        KanopProperties.EmailVerification settings = properties.auth().emailVerification();
        String secret = tokens.issue(user.getId(), Purpose.EMAIL_CHANGE, settings.ttl(), settings.maxRequestsPerHour())
                .orElseThrow(() -> RetryLaterException.rateLimited("Too many e-mail change links, try again later",
                        AccountTokens.RATE_WINDOW));
        notifier.sendEmailChangeLink(user, secret, settings.ttl());
    }

    private User current() {
        return userRepository.findById(BrowserSession.userId(BROWSER_ONLY))
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND));
    }
}
