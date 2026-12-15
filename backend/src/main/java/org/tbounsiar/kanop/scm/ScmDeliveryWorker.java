// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.ScmDelivery;
import org.tbounsiar.kanop.api.model.ScmDeliveryStatus;
import org.tbounsiar.kanop.api.repository.ScmDeliveryRepository;
import org.tbounsiar.kanop.api.service.DevLinkRecorder;
import org.tbounsiar.kanop.api.service.DocCodeReviews;
import org.tbounsiar.kanop.api.service.AutomaticTransitions;
import org.tbounsiar.kanop.api.service.DevLinkRecorder.Recorded;
import org.tbounsiar.kanop.api.service.IssueSync;
import org.tbounsiar.kanop.api.service.ReviewCommenter;
import org.tbounsiar.kanop.common.BackgroundPoller;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scm.ScmEvent.IssueEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewEvent;
import tools.jackson.databind.json.JsonMapper;

/**
 * Processes accepted deliveries after the webhook request committed (woken up at once, and polled
 * as a safety net). A delivery is claimed with a conditional update, so several instances never
 * process it twice; it is retried up to MAX_ATTEMPTS times, then left FAILED. Payloads and errors
 * are never logged beyond the exception class.
 */
@Slf4j
@Component
public class ScmDeliveryWorker implements DisposableBean {

    static final int MAX_ATTEMPTS = 3;
    private static final int BATCH = 20;
    private static final Duration STALE = Duration.ofMinutes(5);
    private static final Duration PURGE_EVERY = Duration.ofHours(1);
    private static final List<ScmDeliveryStatus> FINISHED = List.of(ScmDeliveryStatus.DONE, ScmDeliveryStatus.FAILED);

    private final ScmDeliveryRepository deliveries;
    private final DevLinkRecorder recorder;
    private final ReviewCommenter commenter;
    private final AutomaticTransitions transitions;
    private final IssueSync issueSync;
    private final DocCodeReviews docCodeReviews;
    private final JsonMapper jsonMapper;
    private final TransactionTemplate transaction;
    private final KanopProperties.Scm settings;
    private final Clock clock;
    private final BackgroundPoller poller = new BackgroundPoller("kanop-scm-deliveries", this::poll);
    private volatile Instant lastPurge = Instant.EPOCH;

    public ScmDeliveryWorker(ScmDeliveryRepository deliveries, DevLinkRecorder recorder, ReviewCommenter commenter,
                             AutomaticTransitions transitions, IssueSync issueSync, DocCodeReviews docCodeReviews,
                             JsonMapper jsonMapper,
                             PlatformTransactionManager transactions, KanopProperties properties, Clock clock) {
        this.deliveries = deliveries;
        this.recorder = recorder;
        this.commenter = commenter;
        this.transitions = transitions;
        this.issueSync = issueSync;
        this.docCodeReviews = docCodeReviews;
        this.jsonMapper = jsonMapper;
        this.transaction = new TransactionTemplate(transactions);
        this.settings = properties.scm();
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        poller.start(settings.pollInterval());
    }

    public void wakeUp() {
        poller.wakeUp();
    }

    void poll() {
        Instant now = Instant.now(clock);
        transaction.executeWithoutResult(status -> deliveries.releaseStale(now.minus(STALE)));
        List<Long> pending = transaction.execute(status -> deliveries.findPending(Limit.of(BATCH)));
        for (Long id : pending == null ? List.<Long>of() : pending) {
            Integer claimed = transaction.execute(status -> deliveries.claim(id, Instant.now(clock)));
            if (claimed != null && claimed == 1) {
                process(id);
            }
        }
        if (Duration.between(lastPurge, now).compareTo(PURGE_EVERY) >= 0) {
            lastPurge = now;
            purge(now);
        }
    }

    // The row holds the body hash that deduplicates signed deliveries, so it outlives the payload.
    public void purge(Instant now) {
        int payloadDays = settings.deliveryRetentionDays();
        int hashDays = Math.max(payloadDays, settings.deliveryHashRetentionDays());
        transaction.executeWithoutResult(status -> {
            deliveries.clearPayloadsReceivedBefore(now.minus(Duration.ofDays(payloadDays)), FINISHED);
            deliveries.deleteReceivedBefore(now.minus(Duration.ofDays(hashDays)), FINISHED);
        });
    }

    private void process(Long id) {
        Recorded recorded;
        Long repositoryId;
        ScmEvent event;
        try {
            ScmDelivery delivery = transaction.execute(status -> deliveries.findById(id).orElse(null));
            if (delivery == null) {
                return;
            }
            repositoryId = delivery.getRepositoryId();
            event = jsonMapper.readValue(delivery.getPayload(), ScmEvent.class);
            recorded = transaction.execute(status -> recorder.record(repositoryId, event));
        } catch (RuntimeException exception) {
            String error = exception.getClass().getSimpleName();
            log.warn("SCM delivery {} failed: {}", id, error);
            transaction.executeWithoutResult(status -> deliveries.findById(id).ifPresent(delivery -> fail(delivery, error)));
            return;
        }
        if (recorded == null) {
            return;
        }
        // Each move in its own transaction, before DONE: a crash in between reprocesses the delivery, and since
        // links are upserts and moves only go forward, nothing is done twice.
        transitions.apply(recorded.triggers());
        if (event instanceof IssueEvent issue) {
            issueSync.apply(repositoryId, issue);
        }
        if (event instanceof ReviewEvent review) {
            docCodeReviews.apply(repositoryId, review);
        }
        transaction.executeWithoutResult(status -> deliveries.findById(id).ifPresent(delivery -> {
            delivery.setStatus(ScmDeliveryStatus.DONE);
            delivery.setPayload(null);
            delivery.setLockedAt(null);
            delivery.setLastError(null);
        }));
        // After the commit, so a slow forge holds no transaction.
        if (recorded.comment() != null) {
            commenter.post(recorded.comment());
        }
    }

    private static void fail(ScmDelivery delivery, String error) {
        delivery.setStatus(delivery.getAttempts() >= MAX_ATTEMPTS ? ScmDeliveryStatus.FAILED : ScmDeliveryStatus.PENDING);
        delivery.setLockedAt(null);
        delivery.setLastError(error);
    }

    @Override
    public void destroy() throws InterruptedException {
        poller.stop();
    }
}
