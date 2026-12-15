// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AdminUserDto;
import org.tbounsiar.kanop.api.dto.CreateUserRequest;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.dto.SetPasswordRequest;
import org.tbounsiar.kanop.api.dto.UpdateUserRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.UserSessions;

// Accounts are never deleted here (disabled instead; PendingAccounts deletes abandoned registrations only) and
// never created as administrators: the right is granted afterwards (setAdmin). Creation works whatever
// kanop.auth.registration-enabled says.
@Slf4j
@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminUserService {

    /** PENDING: self-registered accounts still waiting for their activation link. */
    public enum State {
        ENABLED, DISABLED, PENDING, ALL
    }

    private final UserRepository userRepository;
    private final UserAccounts accounts;
    private final UserSessions sessions;
    private final AccountNotifier notifier;
    private final Clock clock;
    private final AuditTrail auditTrail;

    @Transactional(readOnly = true)
    public PageDto<AdminUserDto> list(String query, State state, int page, int size) {
        String pattern = query == null || query.isBlank() ? null : SearchPatterns.contains(query);
        State selected = state == null ? State.ALL : state;
        Boolean enabled = switch (selected) {
            case ENABLED -> true;
            case DISABLED -> false;
            case PENDING, ALL -> null;
        };
        Boolean pending = selected == State.PENDING ? Boolean.TRUE : null;
        long activeAdministrators = userRepository.countActiveAdministrators();
        return PageDto.of(userRepository.searchAll(pattern, enabled, pending,
                PageRequests.of(page, size, Sort.by("username", "id"))),
                user -> AdminUserDto.of(user, last(user, activeAdministrators)));
    }

    @Transactional(readOnly = true)
    public AdminUserDto get(Long id) {
        return dto(find(id));
    }

    @Transactional
    public AdminUserDto create(CreateUserRequest request) {
        User user = accounts.create(request);
        log.info("User {} created by administrator {}", user.getId(), CurrentUser.id());
        auditTrail.record(AuditAction.USER_CREATED, AuditTarget.user(user));
        return dto(user);
    }

    @Transactional
    public AdminUserDto update(Long id, UpdateUserRequest request) {
        User user = find(id);
        List<String> before = profile(user);
        accounts.changeUsername(user, request.username());
        accounts.changeProfile(user, request.email(), request.firstName(), request.lastName());
        if (!before.equals(profile(user))) {
            auditTrail.record(AuditAction.USER_UPDATED, AuditTarget.user(user));
        }
        return dto(user);
    }

    // Disabling revokes the personal access tokens, removes the OAuth authorizations and ends the browser sessions;
    // memberships are kept.
    @Transactional
    public AdminUserDto setEnabled(Long id, boolean enabled) {
        User user = find(id);
        if (!enabled && user.getId().equals(CurrentUser.id())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.CANNOT_DISABLE_SELF,
                    "An administrator cannot disable their own account");
        }
        if (!enabled && user.isAdmin()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.CANNOT_DISABLE_ADMIN,
                    "An administrator account cannot be disabled");
        }
        if (user.isEnabled() == enabled) {
            return dto(user);
        }
        user.setEnabled(enabled);
        if (!enabled) {
            accounts.endGrants(user);
            sessions.expireAll(user.getId());
        }
        log.info("User {} {} by administrator {}", user.getId(), enabled ? "enabled" : "disabled", CurrentUser.id());
        auditTrail.record(enabled ? AuditAction.USER_ENABLED : AuditAction.USER_DISABLED, AuditTarget.user(user));
        return dto(user);
    }

    // A browser session keeps the authorities of its login, so the user's sessions end and the next sign-in carries
    // the new right; bearer tokens load the user on every request and follow at once. Only an account that can
    // sign in gets the right, and the last active administrator keeps it, whoever asks (themselves included): a
    // pending or disabled administrator would leave nobody able to administer. The other administrators are told
    // by mail.
    @Transactional
    public AdminUserDto setAdmin(Long id, boolean admin) {
        List<User> administrators = admin ? List.of() : userRepository.lockActiveAdministrators();
        User user = find(id);
        if (user.isAdmin() == admin) {
            return dto(user);
        }
        if (admin && !user.isActive()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ACCOUNT_NOT_ACTIVE,
                    "Only an enabled account with its registration complete can become administrator");
        }
        if (!admin && administrators.size() == 1 && administrators.getFirst().getId().equals(user.getId())) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.LAST_ADMINISTRATOR,
                    "The last active administrator cannot lose the administrator right");
        }
        user.setAdmin(admin);
        sessions.expireAll(user.getId());
        Long actorId = CurrentUser.id();
        log.info("Administrator right of user {} {} by administrator {}", user.getId(),
                admin ? "granted" : "revoked", actorId);
        auditTrail.record(admin ? AuditAction.ADMIN_GRANTED : AuditAction.ADMIN_REVOKED, AuditTarget.user(user));
        List<User> others = userRepository.findActiveAdministrators().stream()
                .filter(other -> !other.getId().equals(actorId)).toList();
        notifier.sendAdministratorRightChanged(others, find(actorId), user, admin, Instant.now(clock));
        return dto(user);
    }

    // For a self-registered account whose link went astray: the administrator vouches for the address, as for an
    // account they create. Its activation links stop working.
    @Transactional
    public AdminUserDto activate(Long id) {
        User user = find(id);
        if (user.isRegistrationPending()) {
            accounts.activate(user);
            log.info("User {} activated by administrator {}", user.getId(), CurrentUser.id());
            auditTrail.record(AuditAction.USER_ACTIVATED, AuditTarget.user(user));
        }
        return dto(user);
    }

    // Ends the user's browser sessions, tokens and OAuth authorizations (UserAccounts); administrators setting
    // their own password keep only their current session.
    @Transactional
    public void setPassword(Long id, SetPasswordRequest request) {
        User user = find(id);
        accounts.replacePassword(user, request.password());
        log.info("Password of user {} set by administrator {}", user.getId(), CurrentUser.id());
        auditTrail.record(AuditAction.PASSWORD_SET, AuditTarget.user(user));
    }

    private AdminUserDto dto(User user) {
        return AdminUserDto.of(user, last(user, userRepository.countActiveAdministrators()));
    }

    private static boolean last(User user, long activeAdministrators) {
        return user.isAdmin() && user.isActive() && activeAdministrators == 1;
    }

    private static List<String> profile(User user) {
        return Arrays.asList(user.getUsername(), user.getEmail(), user.getFirstName(), user.getLastName());
    }

    private User find(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
    }
}
