// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Locale;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.NewAccount;
import org.tbounsiar.kanop.api.dto.RegisterRequest;
import org.tbounsiar.kanop.api.event.EmailChangedEvent;
import org.tbounsiar.kanop.api.event.RegistrationAttemptedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.RetryLaterException;
import org.tbounsiar.kanop.api.exception.UniqueConstraints;
import org.tbounsiar.kanop.api.model.AccountToken;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.UserSessions;
import org.tbounsiar.kanop.auth.internal.LoginThrottle;
import org.tbounsiar.kanop.auth.internal.LoginThrottledException;
import org.tbounsiar.kanop.auth.token.KanopAuthorizationService;
import org.tbounsiar.kanop.common.net.ClientAddress;

// Account rules shared by self-service and administration. Package-private: callers are services that
// already enforce their own authorization.
@Component
@RequiredArgsConstructor
class UserAccounts {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final PersonalAccessTokenService personalAccessTokens;
    private final ApplicationEventPublisher events;
    private final LoginThrottle loginThrottle;
    private final UserSessions sessions;
    private final KanopAuthorizationService oauthAuthorizations;
    private final AccountTokens accountTokens;

    User create(NewAccount account) {
        return create(new User(), account);
    }

    private User create(User user, NewAccount account) {
        applyUsername(user, account.username());
        applyProfile(user, account.email(), account.firstName(), account.lastName());
        if (account.password() != null) {
            user.setPasswordHash(passwordEncoder.encode(account.password()));
        }
        try {
            return userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw uniquenessError(exception);
        }
    }

    // Self-registration answers the same whether the e-mail is new or taken: a taken one creates nothing, and its
    // owner is told by mail instead (RegistrationAttemptedEvent). The password is hashed in both cases, so both take
    // the same time. A taken username is still refused: usernames are shown to other users anyway. A new account is
    // pending until the link mailed to its address is followed, so signing in does not tell that it was free.
    Optional<User> register(RegisterRequest account) {
        User owner = userRepository.findByEmail(normalizedEmail(account.email())).orElse(null);
        if (owner == null) {
            User user = new User();
            user.setRegistrationPending(true);
            if (account.language() != null) {
                user.setLanguage(account.language());
            }
            return Optional.of(create(user, account));
        }
        freeUsername(account.username(), null);
        passwordEncoder.encode(account.password());
        notifyOwner(owner);
        return Optional.empty();
    }

    // A registration that lost the race for its e-mail to a concurrent one: its owner is told, as for a taken one.
    void registrationRaced(String email) {
        userRepository.findByEmail(normalizedEmail(email)).ifPresent(this::notifyOwner);
    }

    private void notifyOwner(User owner) {
        events.publishEvent(new RegistrationAttemptedEvent(owner.getId()));
    }

    void changeUsername(User user, String requested) {
        applyUsername(user, requested);
        flush();
    }

    // An administrator's change: the e-mail applies at once (the administrator vouches for it) and replaces any
    // change the user asked for. The previous address is told of it (EmailChangedEvent): password reset links go to
    // the new one.
    void changeProfile(User user, String requestedEmail, String firstName, String lastName) {
        String previousEmail = user.getEmail();
        applyProfile(user, requestedEmail, firstName, lastName);
        flush();
        if (!previousEmail.equals(user.getEmail())) {
            dropEmailChange(user);
            events.publishEvent(new EmailChangedEvent(user.getId(), previousEmail));
        }
    }

    void rename(User user, String firstName, String lastName) {
        applyNames(user, firstName, lastName);
    }

    // The address the user asked for, once its link was followed. It may have been taken since the request.
    void applyPendingEmail(User user) {
        String previousEmail = user.getEmail();
        requireFreeEmail(user.getPendingEmail());
        user.setEmail(user.getPendingEmail());
        user.setPendingEmail(null);
        flush();
        events.publishEvent(new EmailChangedEvent(user.getId(), previousEmail));
    }

    // The activation links already sent stop working. Same detaching as dropEmailChange.
    void activate(User user) {
        user.setRegistrationPending(false);
        accountTokens.revokeAll(user.getId(), AccountToken.Purpose.EMAIL_VERIFICATION);
    }

    // Revoking flushes then clears the persistence context: the user is detached afterwards.
    void dropEmailChange(User user) {
        user.setPendingEmail(null);
        accountTokens.revokeAll(user.getId(), AccountToken.Purpose.EMAIL_CHANGE);
    }

    boolean changesEmail(User user, String requestedEmail) {
        return !normalizedEmail(requestedEmail).equals(user.getEmail());
    }

    void requireFreeEmail(String email) {
        if (userRepository.existsByEmail(email)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.EMAIL_TAKEN);
        }
    }

    // Throttled like a sign-in with the username, so a stolen session cannot guess the password. A missing one is no
    // guess. A right one ends the check without clearing the failures: only a sign-in or a new password does.
    void requireCurrentPassword(User user, String rawPassword) {
        if (rawPassword == null || rawPassword.isEmpty() || user.getPasswordHash() == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_PASSWORD);
        }
        try (LoginThrottle.Attempt attempt = loginThrottle.reserve(user.getUsername(), ClientAddress.currentNetwork())) {
            if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
                attempt.failed();
                throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_PASSWORD);
            }
        } catch (LoginThrottledException exception) {
            throw RetryLaterException.rateLimited("Too many failed password checks, try again later",
                    exception.getRetryAfter());
        }
    }

    // Change by a signed-in user or an administrator: the browser session making it stays signed in when it is the
    // user's own (own password, administrator's own), every other session of the user ends.
    void replacePassword(User user, String rawPassword) {
        setPassword(user, rawPassword);
        sessions.expireOthers(user.getId());
    }

    // The reset link can be the way out of a stolen session, so no session is kept, not even the one following it.
    // Coming from the mailbox, it also confirms a pending registration: whoever owns the address takes the account
    // over, even when someone else registered it with their address.
    void resetPassword(User user, String rawPassword) {
        user.setRegistrationPending(false);
        setPassword(user, rawPassword);
        sessions.expireAll(user.getId());
    }

    // A new password also clears the failed sign-ins of the account and ends what was granted under the old one.
    private void setPassword(User user, String rawPassword) {
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        loginThrottle.forget(user.getUsername(), user.getEmail());
        endGrants(user);
    }

    // Personal access tokens (revoked with this transaction) and OAuth authorizations (removed after the commit),
    // whose access tokens are refused from then on, also if the account is enabled again later.
    void endGrants(User user) {
        personalAccessTokens.revokeAllInternal(user.getId());
        oauthAuthorizations.removeAll(user.getId());
    }

    private void applyUsername(User user, String requested) {
        user.setUsername(freeUsername(requested, user.getUsername()));
    }

    // current: the username the account already has, which it may keep.
    private String freeUsername(String requested, String current) {
        String username = requested.trim().toLowerCase(Locale.ROOT);
        if (!username.equals(current) && userRepository.existsByUsername(username)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.USERNAME_TAKEN);
        }
        return username;
    }

    static String normalizedEmail(String requested) {
        return requested.trim().toLowerCase(Locale.ROOT);
    }

    private void applyProfile(User user, String requestedEmail, String firstName, String lastName) {
        String email = normalizedEmail(requestedEmail);
        if (!email.equals(user.getEmail())) {
            requireFreeEmail(email);
        }
        user.setEmail(email);
        applyNames(user, firstName, lastName);
    }

    private static void applyNames(User user, String firstName, String lastName) {
        user.setFirstName(firstName.trim());
        user.setLastName(lastName.trim());
    }

    // The exists checks above race with a concurrent request; flushing here makes the unique constraint
    // fail inside the service call, so REST and MCP both get the domain code instead of a commit-time CONFLICT.
    private void flush() {
        try {
            userRepository.flush();
        } catch (DataIntegrityViolationException exception) {
            throw uniquenessError(exception);
        }
    }

    private static RuntimeException uniquenessError(DataIntegrityViolationException exception) {
        if (UniqueConstraints.violates(exception, "uk_app_user_username")) {
            return new ApiRuntimeException(HttpStatus.CONFLICT, Code.USERNAME_TAKEN);
        }
        if (UniqueConstraints.violates(exception, "uk_app_user_email")) {
            return new ApiRuntimeException(HttpStatus.CONFLICT, Code.EMAIL_TAKEN);
        }
        return exception;
    }
}
