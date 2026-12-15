// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.StateChangeCause.Kind;
import org.tbounsiar.kanop.api.event.StoryStateChangedEvent;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmImportedIssue;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.ScmImportedIssueRepository;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Sends the progress of a synced story back to its issues: a story that becomes done closes them, a story taken
 * back from done reopens them. What to send is decided right after the commit, from the state the change was made
 * in (app active, sync on); only the calls to the forge run on one background thread, so the forge never slows
 * the request down and the closes and reopens of a story reach the forge in order. A change that came from the
 * issue itself is not sent back.
 */
@Slf4j
@Service
public class IssueStateWriter {

    private final ScmImportedIssueRepository importedRepository;
    private final ProjectApps projectApps;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final TransactionTemplate readOnly;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "issue-state-writer");
        thread.setDaemon(true);
        return thread;
    });

    public IssueStateWriter(ScmImportedIssueRepository importedRepository, ProjectApps projectApps,
                            ScmProviders providers, ScmSecretCipher cipher, PlatformTransactionManager transactions) {
        this.importedRepository = importedRepository;
        this.projectApps = projectApps;
        this.providers = providers;
        this.cipher = cipher;
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
        // Its own transaction: after the commit, the request's transaction is finished but still bound.
        this.readOnly.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    private record Write(Long repositoryId, ScmType type, String baseUrl, String credential, String fullPath,
                         long number, boolean open) {

        @Override
        public String toString() {
            return "Write[" + repositoryId + " #" + number + "]";
        }
    }

    // fallbackExecution: a change published outside a transaction is already saved, so it is sent too.
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onStoryState(StoryStateChangedEvent event) {
        boolean closes = event.to() == StoryState.DONE;
        boolean reopens = event.from() == StoryState.DONE && event.to() != StoryState.DONE;
        if ((!closes && !reopens) || fromIssue(event.cause())) {
            return;
        }
        // Decided here rather than on the background thread: an app switched on again a moment later must not
        // send the change of a story done while it was off.
        List<Write> writes = prepare(event.storyId(), event.projectId(), reopens);
        if (writes.isEmpty()) {
            return;
        }
        try {
            executor.execute(() -> send(writes));
        } catch (RejectedExecutionException exception) {
            log.warn("Issue state of story {} not sent: shutting down", event.storyId());
        }
    }

    @PreDestroy
    void stop() {
        executor.shutdownNow();
    }

    private static boolean fromIssue(StateChangeCause cause) {
        return cause != null && (cause.kind() == Kind.FORGE_ISSUE_CLOSED || cause.kind() == Kind.FORGE_ISSUE_REOPENED);
    }

    private List<Write> prepare(Long storyId, Long projectId, boolean open) {
        try {
            return readOnly.execute(status -> writes(storyId, projectId, open));
        } catch (ApiRuntimeException exception) {
            log.warn("Issue state of story {} not prepared: {}", storyId, exception.getCode());
        } catch (RuntimeException exception) {
            log.warn("Issue state of story {} not prepared: {}", storyId, exception.getClass().getSimpleName());
        }
        return List.of();
    }

    private void send(List<Write> writes) {
        for (Write write : writes) {
            try {
                providers.get(write.type()).setIssueState(write.baseUrl(), write.credential(), write.fullPath(),
                        write.number(), write.open());
            } catch (ApiRuntimeException exception) {
                log.warn("Issue {} of repository {} not {}: {}", write.number(), write.repositoryId(),
                        write.open() ? "reopened" : "closed", exception.getCode());
            } catch (RuntimeException exception) {
                log.warn("Issue {} of repository {} not {}: {}", write.number(), write.repositoryId(),
                        write.open() ? "reopened" : "closed", exception.getClass().getSimpleName());
            }
        }
    }

    // Same conditions as the inbound sync: app active, sync on, its user still enabled, a token to act with.
    private List<Write> writes(Long storyId, Long projectId, boolean open) {
        if (!projectApps.isActive(projectId, IssueSyncApp.ID)) {
            return List.of();
        }
        return importedRepository.findByStoryId(storyId).stream()
                .filter(imported -> syncing(imported.getRepository()))
                .map(imported -> {
                    ScmRepository repository = imported.getRepository();
                    ScmConnection connection = repository.getConnection();
                    return new Write(repository.getId(), connection.getType(), connection.getBaseUrl(),
                            cipher.decrypt(connection.getApiCredentialEnc()), repository.getFullPath(),
                            imported.getIssueNumber(), open);
                })
                .filter(write -> write.credential() != null && providers.get(write.type()).syncsIssues())
                .toList();
    }

    private static boolean syncing(ScmRepository repository) {
        User user = repository.getIssueSyncBy();
        return user != null && user.isEnabled();
    }
}
