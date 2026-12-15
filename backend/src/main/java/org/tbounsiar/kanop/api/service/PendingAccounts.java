// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * Deletes the self-registered accounts whose link was never followed within
 * {@code kanop.auth.email-verification.pending-account-ttl}, with their links, so that an abandoned registration
 * does not hold its username and address for ever. Checked every hour; a background job, not called by users.
 */
@Slf4j
@Component
public class PendingAccounts {

    private static final Duration INTERVAL = Duration.ofHours(1);

    private final UserRepository userRepository;
    private final TransactionTemplate transaction;
    private final Duration ttl;
    private final Clock clock;
    private final BackgroundPoller poller = new BackgroundPoller("kanop-pending-accounts", this::deleteExpired);

    public PendingAccounts(UserRepository userRepository, PlatformTransactionManager transactionManager,
                           KanopProperties properties, Clock clock) {
        this.userRepository = userRepository;
        this.transaction = new TransactionTemplate(transactionManager);
        this.ttl = properties.auth().emailVerification().pendingAccountTtl();
        this.clock = clock;
    }

    @PostConstruct
    void start() {
        poller.start(INTERVAL);
    }

    @PreDestroy
    void stop() throws InterruptedException {
        poller.stop();
    }

    // One transaction per account: a reference the query does not know about (a foreign key without cascade)
    // keeps that account and no other.
    public void deleteExpired() {
        Instant before = clock.instant().minus(ttl);
        int deleted = 0;
        for (Long id : userRepository.findExpiredPending(before)) {
            try {
                Integer count = transaction.execute(status -> userRepository.deleteExpiredPending(id, before));
                deleted += count == null ? 0 : count;
            } catch (DataIntegrityViolationException exception) {
                log.warn("Pending account {} kept: still referenced", id);
            }
        }
        if (deleted > 0) {
            log.info("{} pending account(s) deleted after {} without activation", deleted, ttl);
        }
    }
}
