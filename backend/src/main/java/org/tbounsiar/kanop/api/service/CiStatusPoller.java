// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmCiPoll;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.repository.ScmCiPollRepository;
import org.tbounsiar.kanop.api.repository.ScmCiPollRepository.Candidate;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.config.CiPollProperties;
import org.tbounsiar.kanop.scm.CommitStatuses;
import org.tbounsiar.kanop.scm.PayloadSupport;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Reads the commit statuses of recently linked commits from the forges that send no webhook for them, and
 * records them as the webhook would (same sources, the forge's status id orders both), so polling and
 * webhooks converge on the latest status of each context. System work: no caller, no @PreAuthorize.
 */
@Slf4j
@Service
public class CiStatusPoller implements DisposableBean {

    // Answers that say the forge or the credential is unusable for the whole connection, not for one commit.
    private static final Set<Code> CONNECTION_FAILURES = Set.of(Code.SCM_FORGE_ACCESS_DENIED,
            Code.SCM_FORGE_UNAVAILABLE, Code.SCM_BASE_URL_NOT_ALLOWED, Code.SCM_SECRET_UNREADABLE,
            Code.SCM_ENCRYPTION_KEY_MISSING);
    // Due rows read per round beyond maxPerRun, so that rows of skipped connections do not use the budget.
    private static final int DUE_FACTOR = 5;

    private final ScmCiPollRepository polls;
    private final ScmRepositoryRepository repositories;
    private final CiStatusRecorder recorder;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final CiPollProperties settings;
    private final Clock clock;
    private final TransactionTemplate transaction;
    private final BackgroundPoller poller = new BackgroundPoller("kanop-scm-ci-poll", this::runOnce);
    private final Map<Long, ConnectionFailure> failures = new ConcurrentHashMap<>();

    public CiStatusPoller(ScmCiPollRepository polls, ScmRepositoryRepository repositories, CiStatusRecorder recorder,
                          ScmProviders providers, ScmSecretCipher cipher, CiPollProperties settings, Clock clock,
                          PlatformTransactionManager transactions) {
        this.polls = polls;
        this.repositories = repositories;
        this.recorder = recorder;
        this.providers = providers;
        this.cipher = cipher;
        this.settings = settings;
        this.clock = clock;
        this.transaction = new TransactionTemplate(transactions);
    }

    private record Target(Long connectionId, String fullPath, ScmType type, String baseUrl, String credential) {

        @Override
        public String toString() {
            return "Target[" + connectionId + ", " + fullPath + "]";
        }
    }

    private record ConnectionFailure(int count, Instant until) {
    }

    /** What one round has done per connection. */
    private static final class Round {
        private final Map<Long, Integer> reads = new HashMap<>();
        private final Set<Long> skipped = new HashSet<>();
        private int total;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        if (settings.enabled()) {
            poller.start(settings.interval());
        }
    }

    /** One round: forget commits past the window, enrol the newly linked ones, read those that are due. */
    public void runOnce() {
        Set<ScmType> types = providers.pollingCommitStatuses();
        // Stored timestamps keep microseconds at most (rounded): a finer "now" could leave a row due at "now"
        // stored a little later, and so not due in this round.
        Instant now = Instant.now(clock).truncatedTo(ChronoUnit.MILLIS);
        Instant since = now.minus(settings.window());
        transaction.executeWithoutResult(status -> polls.deleteEnrolledBefore(since));
        if (types.isEmpty()) {
            return;
        }
        enrol(types, now, since);
        List<Long> due = transaction.execute(status ->
                polls.findDue(now, since, Limit.of(settings.maxPerRun() * DUE_FACTOR)));
        Round round = new Round();
        for (Long id : due == null ? List.<Long>of() : due) {
            if (round.total >= settings.maxPerRun()) {
                break;
            }
            try {
                poll(id, now, round);
            } catch (RuntimeException exception) {
                log.warn("CI status poll of row {} failed: {}", id, exception.getClass().getSimpleName());
            }
        }
    }

    private void enrol(Set<ScmType> types, Instant now, Instant since) {
        Limit limit = Limit.of(settings.maxPerRun());
        Set<Candidate> found = new LinkedHashSet<>();
        transaction.executeWithoutResult(status -> {
            found.addAll(polls.findNewCommits(types, since, limit));
            found.addAll(polls.findNewReviewHeads(types, since, limit));
        });
        Map<Long, Long> live = new HashMap<>();
        for (Candidate candidate : found) {
            String sha = PayloadSupport.sha(candidate.sha());
            if (sha == null || !sha.equals(candidate.sha())) {
                continue;
            }
            long count = live.computeIfAbsent(candidate.repositoryId(), repositoryId -> transaction.execute(
                    status -> polls.countByRepositoryId(repositoryId)));
            if (count >= settings.maxPerRepository()) {
                continue;
            }
            try {
                transaction.executeWithoutResult(status -> {
                    ScmCiPoll poll = new ScmCiPoll();
                    poll.setRepositoryId(candidate.repositoryId());
                    poll.setSha(sha);
                    poll.setEnrolledAt(now);
                    poll.setNextPollAt(now);
                    polls.saveAndFlush(poll);
                });
                live.put(candidate.repositoryId(), count + 1);
            } catch (DataIntegrityViolationException exception) {
                // Enrolled meanwhile by another node.
            }
        }
    }

    private void poll(Long id, Instant now, Round round) {
        ScmCiPoll poll = transaction.execute(status -> polls.findById(id).orElse(null));
        if (poll == null) {
            return;
        }
        // Like webhooks, nothing is recorded for an archived project.
        Target target = transaction.execute(status -> repositories.findById(poll.getRepositoryId())
                .filter(repository -> !repository.getConnection().getProject().isArchived())
                .map(CiStatusPoller::target).orElse(null));
        if (target == null || !mayRead(target.connectionId(), now, round)) {
            return;
        }
        Integer claimed = transaction.execute(status -> polls.claim(id, now, now.plus(backoff(poll.getAttempts()))));
        if (claimed == null || claimed != 1) {
            return;
        }
        round.total++;
        round.reads.merge(target.connectionId(), 1, Integer::sum);
        CommitStatuses statuses;
        try {
            statuses = providers.get(target.type()).commitStatuses(target.baseUrl(),
                    cipher.decrypt(target.credential()), target.fullPath(), poll.getSha());
        } catch (ApiRuntimeException exception) {
            failed(id, target, exception.getCode(), now, round);
            return;
        }
        failures.remove(target.connectionId());
        transaction.executeWithoutResult(status -> {
            statuses.statuses().forEach(event -> recorder.record(poll.getRepositoryId(), event));
            // Final now, but a CI may still add a context: read again at the longest delay until the window ends.
            if (statuses.finished()) {
                polls.findById(id).ifPresent(stored -> {
                    Instant late = now.plus(settings.maxBackoff());
                    if (stored.getNextPollAt().isBefore(late)) {
                        stored.setNextPollAt(late);
                    }
                });
            }
        });
    }

    private boolean mayRead(Long connectionId, Instant now, Round round) {
        if (round.skipped.contains(connectionId)
                || round.reads.getOrDefault(connectionId, 0) >= settings.maxPerConnection()) {
            return false;
        }
        ConnectionFailure failure = failures.get(connectionId);
        return failure == null || !now.isBefore(failure.until());
    }

    private void failed(Long id, Target target, Code code, Instant now, Round round) {
        if (code == Code.SCM_FORGE_REPOSITORY_NOT_FOUND) {
            // The commit (or the repository) is gone from the forge.
            transaction.executeWithoutResult(status -> polls.findById(id).ifPresent(stored -> stored.setFinished(true)));
            return;
        }
        if (!CONNECTION_FAILURES.contains(code)) {
            log.info("CI status poll of connection {} failed: {}", target.connectionId(), code);
            return;
        }
        ConnectionFailure previous = failures.get(target.connectionId());
        int count = previous == null ? 1 : previous.count() + 1;
        Instant until = now.plus(backoff(count - 1));
        failures.put(target.connectionId(), new ConnectionFailure(count, until));
        round.skipped.add(target.connectionId());
        log.warn("CI status poll skips connection {} until {}: {}", target.connectionId(), until, code);
    }

    /** Connection back-offs are kept in memory, per node; tests start each scenario without them. */
    public void forgetConnectionFailures() {
        failures.clear();
    }

    // The delay after the n-th read (n from 0): initial, doubled each time, capped.
    Duration backoff(int attempts) {
        Duration delay = settings.initialBackoff();
        for (int read = 0; read < attempts && delay.compareTo(settings.maxBackoff()) < 0; read++) {
            delay = delay.multipliedBy(2);
        }
        return delay.compareTo(settings.maxBackoff()) > 0 ? settings.maxBackoff() : delay;
    }

    private static Target target(ScmRepository repository) {
        return new Target(repository.getConnection().getId(), repository.getFullPath(),
                repository.getConnection().getType(), repository.getConnection().getBaseUrl(),
                repository.getConnection().getApiCredentialEnc());
    }

    @Override
    public void destroy() throws InterruptedException {
        poller.stop();
    }
}
