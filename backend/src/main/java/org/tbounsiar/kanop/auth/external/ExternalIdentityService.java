// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.exception.UniqueConstraints;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserIdentity;
import org.tbounsiar.kanop.api.repository.UserIdentityRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.external.SsoAuthenticationException.Reason;
import org.tbounsiar.kanop.config.KanopProperties;

@Service
public class ExternalIdentityService {

    private static final Pattern INVALID_USERNAME_CHARS = Pattern.compile("[^a-z0-9._-]");
    private static final int MAX_BASE_LENGTH = 90;
    public static final String PLACEHOLDER_EMAIL_DOMAIN = "@sso.invalid";
    private static final List<String> RACED_CONSTRAINTS = List.of(
            "uk_user_identity_issuer_subject", "uk_app_user_username", "uk_app_user_email");
    private static final int ATTEMPTS = 3;

    private final UserRepository userRepository;
    private final UserIdentityRepository identityRepository;
    private final KanopProperties properties;
    private final TransactionTemplate transaction;

    public ExternalIdentityService(UserRepository userRepository, UserIdentityRepository identityRepository,
                                   KanopProperties properties, PlatformTransactionManager transactions) {
        this.userRepository = userRepository;
        this.identityRepository = identityRepository;
        this.properties = properties;
        this.transaction = new TransactionTemplate(transactions);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public KanopPrincipal resolve(ExternalIdentity identity) {
        requireKey(identity, false);
        return retryingRace(() -> resolveOnce(identity));
    }

    public KanopPrincipal link(Long userId, ExternalIdentity identity) {
        requireKey(identity, true);
        return retryingRace(() -> linkOnce(userId, identity));
    }

    // Two callbacks of one identity (two tabs, a double click on the provider button) both find it missing and
    // insert it; the later insert breaks a unique key. Its transaction is lost, so a new one reads again: the
    // identity is now linked (or the username taken, and the next suffix is used).
    private KanopPrincipal retryingRace(Supplier<KanopPrincipal> attempt) {
        for (int remaining = ATTEMPTS; ; remaining--) {
            try {
                return transaction.execute(status -> attempt.get());
            } catch (DataIntegrityViolationException exception) {
                if (remaining == 1 || RACED_CONSTRAINTS.stream()
                        .noneMatch(constraint -> UniqueConstraints.violates(exception, constraint))) {
                    throw exception;
                }
            }
        }
    }

    private KanopPrincipal resolveOnce(ExternalIdentity identity) {
        User user = identityRepository.findByIssuerAndSubject(identity.issuer(), identity.subject())
                .map(existing -> refreshAssertedEmail(existing, identity).getUser())
                .orElse(null);
        if (user == null) {
            if (!properties.auth().sso().autoProvision()) {
                throw new SsoAuthenticationException(Reason.NOT_LINKED, false);
            }
            user = provision(identity);
        }
        requireUsable(user, false);
        return KanopPrincipal.external(user);
    }

    private KanopPrincipal linkOnce(Long userId, ExternalIdentity identity) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new SsoAuthenticationException(Reason.INVALID, true));
        requireUsable(user, true);
        UserIdentity existing = identityRepository.findByIssuerAndSubject(identity.issuer(), identity.subject())
                .orElse(null);
        if (existing != null) {
            if (!existing.getUser().getId().equals(userId)) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.IDENTITY_ALREADY_LINKED);
            }
            refreshAssertedEmail(existing, identity);
            return KanopPrincipal.external(user);
        }
        attach(user, identity);
        return KanopPrincipal.external(user);
    }

    private void requireKey(ExternalIdentity identity, boolean linking) {
        if (isBlank(identity.issuer()) || isBlank(identity.subject())) {
            throw new SsoAuthenticationException(Reason.INVALID, linking);
        }
    }

    private void requireUsable(User user, boolean linking) {
        if (!user.isEnabled()) {
            throw new SsoAuthenticationException(Reason.ACCOUNT_DISABLED, linking);
        }
    }

    private User provision(ExternalIdentity identity) {
        String username = uniqueUsername(identity);
        User user = new User();
        user.setUsername(username);
        user.setEmail(resolveEmail(identity, username));
        user.setFirstName(limit(firstNonBlank(identity.firstName(), username), 100));
        user.setLastName(limit(firstNonBlank(identity.lastName(), "-"), 100));
        userRepository.saveAndFlush(user);
        attach(user, identity);
        return user;
    }

    private void attach(User user, ExternalIdentity identity) {
        UserIdentity link = new UserIdentity();
        link.setUser(user);
        link.setIssuer(identity.issuer());
        link.setSubject(identity.subject());
        link.setRegistrationId(identity.registrationId());
        link.setAssertedEmail(assertedEmail(identity));
        identityRepository.saveAndFlush(link);
    }

    // Each sign-in replaces it: an address the provider no longer asserts must stop matching mappings.
    private UserIdentity refreshAssertedEmail(UserIdentity link, ExternalIdentity identity) {
        String email = assertedEmail(identity);
        if (!Objects.equals(email, link.getAssertedEmail())) {
            link.setAssertedEmail(email);
            identityRepository.saveAndFlush(link);
        }
        return link;
    }

    // The callers pass an e-mail only when the provider vouches for it (OIDC email_verified, SAML attribute).
    static String assertedEmail(ExternalIdentity identity) {
        String email = identity.email() == null ? "" : identity.email().trim().toLowerCase(Locale.ROOT);
        return email.isEmpty() || email.length() > 255 || !email.contains("@") ? null : email;
    }

    private String resolveEmail(ExternalIdentity identity, String username) {
        String email = identity.email() == null ? "" : identity.email().trim().toLowerCase(Locale.ROOT);
        if (email.isEmpty() || email.length() > 255 || userRepository.existsByEmail(email)) {
            return username + PLACEHOLDER_EMAIL_DOMAIN;
        }
        return email;
    }

    private String uniqueUsername(ExternalIdentity identity) {
        String candidate = identity.preferredUsername();
        if (isBlank(candidate)) {
            candidate = identity.subject();
        }
        int at = candidate.indexOf('@');
        if (at > 0) {
            candidate = candidate.substring(0, at);
        }
        String base = INVALID_USERNAME_CHARS.matcher(candidate.trim().toLowerCase(Locale.ROOT)).replaceAll("_");
        base = limit(base, MAX_BASE_LENGTH);
        if (base.length() < 3) {
            base = base + "user";
        }
        String username = base;
        for (int suffix = 2; userRepository.existsByUsername(username); suffix++) {
            username = base + suffix;
        }
        return username;
    }

    private static String firstNonBlank(String value, String fallback) {
        return isBlank(value) ? fallback : value.trim();
    }

    private static String limit(String value, int max) {
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
