// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ConnectionAccountDto;
import org.tbounsiar.kanop.api.dto.LinkForgeAccountRequest;
import org.tbounsiar.kanop.api.dto.MyForgeAccountDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ScmAccount;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.repository.ScmAccountRepository;
import org.tbounsiar.kanop.api.repository.ScmConnectionRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.scm.ForgeAccount;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Forge accounts of users, one per user and connection, keyed by the forge's account id (a login can be renamed
 * and later taken by someone else). A member claims their own account; it attributes links only once the Product
 * Owner or the Scrum Master of the project confirms it. They hold the connection's webhook secret and can already
 * sign any delivery, so their confirmation gives nobody a way to fake an author that they did not have.
 */
@Service
@RequiredArgsConstructor
public class ScmAccountService {

    private static final Comparator<ScmConnection> BY_PROJECT_THEN_NAME = Comparator
            .comparing((ScmConnection connection) -> connection.getProject().getName(), String.CASE_INSENSITIVE_ORDER)
            .thenComparing(ScmConnection::getName, String.CASE_INSENSITIVE_ORDER)
            .thenComparing(ScmConnection::getId);

    private final ScmAccountRepository accountRepository;
    private final ScmConnectionRepository connectionRepository;
    private final ScmConnectionService connectionService;
    private final UserRepository userRepository;
    private final ProjectMemberships memberships;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final Clock clock;

    /** The forge connections of the caller's projects that are not archived, with the caller's account on each. */
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<MyForgeAccountDto> mine() {
        Long userId = CurrentUser.id();
        List<ScmConnection> connections = connectionRepository.findByProjectArchivedFalse();
        Set<Long> projects = memberships.rolesIn(userId,
                connections.stream().map(ScmConnection::getProject).distinct().toList()).keySet();
        Map<Long, ScmAccount> accounts = accountRepository.findByUserId(userId).stream()
                .collect(Collectors.toMap(account -> account.getConnection().getId(), Function.identity()));
        TokenLimits limits = TokenLimits.current();
        return connections.stream().filter(connection -> projects.contains(connection.getProject().getId())
                        && limits.allows(connection.getProject().getId()))
                .sorted(BY_PROJECT_THEN_NAME)
                .map(connection -> MyForgeAccountDto.of(connection, accounts.get(connection.getId()))).toList();
    }

    /**
     * Links the caller's account on the connection, resolved through the forge. Another login than the one
     * linked before needs a new confirmation; the same account (renamed or not) keeps it.
     */
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public MyForgeAccountDto link(Long connectionId, LinkForgeAccountRequest request) {
        Long userId = CurrentUser.id();
        ScmConnection connection = memberConnection(connectionId, userId);
        if (connection.getProject().isArchived()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN, "The project is archived");
        }
        ForgeAccount found = providers.get(connection.getType())
                .account(connection.getBaseUrl(), cipher.decrypt(connection.getApiCredentialEnc()), request.login())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT,
                        Code.SCM_FORGE_ACCOUNT_NOT_FOUND, "The forge has no account with this login"));
        accountRepository.findByConnectionIdAndExternalId(connectionId, found.id())
                .filter(other -> !other.getUser().getId().equals(userId))
                .ifPresent(other -> {
                    throw taken();
                });
        ScmAccount account = accountRepository.findByConnectionIdAndUserId(connectionId, userId).orElseGet(() -> {
            ScmAccount created = new ScmAccount();
            created.setConnection(connection);
            created.setUser(userRepository.getReferenceById(userId));
            return created;
        });
        if (!found.id().equals(account.getExternalId())) {
            account.setConfirmedAt(null);
            account.setConfirmedBy(null);
        }
        account.setExternalId(found.id());
        account.setLogin(login(found, request.login()));
        try {
            accountRepository.saveAndFlush(account);
        } catch (DataIntegrityViolationException exception) {
            throw taken();
        }
        return MyForgeAccountDto.of(connection, account);
    }

    /** Removes the caller's account on the connection; links already attributed keep their author. */
    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void unlink(Long connectionId) {
        accountRepository.findByConnectionIdAndUserId(connectionId, CurrentUser.id()).ifPresent(accountRepository::delete);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public List<ConnectionAccountDto> list(Long projectId, Long connectionId) {
        connectionService.find(projectId, connectionId);
        return accountRepository.findByConnectionIdOrderByLoginAscIdAsc(connectionId).stream()
                .map(ConnectionAccountDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ConnectionAccountDto confirm(Long projectId, Long connectionId, Long accountId) {
        ScmAccount account = find(projectId, connectionId, accountId);
        if (!account.isConfirmed()) {
            account.setConfirmedAt(Instant.now(clock));
            account.setConfirmedBy(userRepository.getReferenceById(CurrentUser.id()));
            accountRepository.saveAndFlush(account);
        }
        return ConnectionAccountDto.of(accountRepository.findByIdAndConnectionId(accountId, connectionId).orElseThrow());
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void remove(Long projectId, Long connectionId, Long accountId) {
        accountRepository.delete(find(projectId, connectionId, accountId));
    }

    // Unknown connection and connection of another project answer the same, so ids reveal nothing.
    private ScmConnection memberConnection(Long connectionId, Long userId) {
        return connectionRepository.findWithProjectById(connectionId)
                .filter(connection -> member(connection.getProject(), userId))
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_CONNECTION_NOT_FOUND));
    }

    private boolean member(Project project, Long userId) {
        return TokenLimits.current().allows(project.getId()) && memberships.of(project.getId(), userId).member();
    }

    private ScmAccount find(Long projectId, Long connectionId, Long accountId) {
        connectionService.find(projectId, connectionId);
        return accountRepository.findByIdAndConnectionId(accountId, connectionId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_ACCOUNT_NOT_FOUND));
    }

    private static String login(ForgeAccount found, String requested) {
        String login = found.login() == null ? requested : found.login();
        return login.length() <= ScmAccount.MAX_LOGIN_LENGTH ? login : requested;
    }

    private static ApiRuntimeException taken() {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.SCM_FORGE_ACCOUNT_TAKEN,
                "Another member has linked this account on this connection");
    }
}
