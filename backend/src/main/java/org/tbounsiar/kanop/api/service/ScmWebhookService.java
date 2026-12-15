// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.WebhookReceipt;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmDelivery;
import org.tbounsiar.kanop.api.model.ScmDeliveryStatus;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.repository.ScmConnectionRepository;
import org.tbounsiar.kanop.api.repository.ScmDeliveryRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.scm.ScmDeliveryWorker;
import org.tbounsiar.kanop.scm.ScmEvent;
import org.tbounsiar.kanop.scm.ScmProvider;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;
import org.tbounsiar.kanop.scm.WebhookDeniedException;
import org.tbounsiar.kanop.scm.WebhookRequest;
import tools.jackson.databind.json.JsonMapper;

/**
 * Receives forge webhooks. There is no Kanop identity here: the provider's signature check on the
 * raw body is the authentication, done before reading anything else. Every authentication failure
 * (unknown connection, no usable secret, bad or stale signature) gives the same 401; the reason is
 * logged without secret, signature or payload. An accepted delivery is only queued: links are
 * written by the ScmDeliveryWorker after this transaction commits.
 */
@Slf4j
@Service
public class ScmWebhookService {

    /** scm_delivery.event_type of a recorded delivery Kanop does not use. */
    static final String IGNORED_EVENT = "ignored";

    private final ScmConnectionRepository connectionRepository;
    private final ScmRepositoryRepository repositoryRepository;
    private final ScmDeliveryRepository deliveryRepository;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final ScmDeliveryWorker worker;
    private final JsonMapper jsonMapper;
    private final TransactionTemplate transaction;
    private final Clock clock;

    public ScmWebhookService(ScmConnectionRepository connectionRepository, ScmRepositoryRepository repositoryRepository,
                             ScmDeliveryRepository deliveryRepository, ScmProviders providers, ScmSecretCipher cipher,
                             ScmDeliveryWorker worker, JsonMapper jsonMapper, PlatformTransactionManager transactions,
                             Clock clock) {
        this.connectionRepository = connectionRepository;
        this.repositoryRepository = repositoryRepository;
        this.deliveryRepository = deliveryRepository;
        this.providers = providers;
        this.cipher = cipher;
        this.worker = worker;
        this.jsonMapper = jsonMapper;
        this.transaction = new TransactionTemplate(transactions);
        this.clock = clock;
    }

    // Forges call without a Kanop identity: the request is authenticated by its signature (parse).
    @PreAuthorize("permitAll()")
    public WebhookReceipt receive(Long connectionId, WebhookRequest request) {
        ScmConnection connection = connectionRepository.findWithProjectById(connectionId)
                .orElseThrow(() -> denied(connectionId, "unknown connection"));
        List<ScmEvent> events = parse(connection, request);
        if (events.isEmpty()) {
            recordIgnored(connectionId, request.bodyDeliveryId());
            return WebhookReceipt.IGNORED;
        }
        if (connection.getProject().isArchived()) {
            return WebhookReceipt.IGNORED;
        }
        // The events of one delivery name the same repository.
        Optional<ScmRepository> repository = repositoryRepository.findByConnectionIdAndFullPathIgnoreCase(
                connectionId, events.getFirst().repositoryPath());
        if (repository.isEmpty()) {
            return WebhookReceipt.IGNORED;
        }
        WebhookReceipt receipt;
        try {
            receipt = transaction.execute(status -> queueAll(connectionId, repository.get().getId(), events));
        } catch (DataIntegrityViolationException exception) {
            receipt = WebhookReceipt.DUPLICATE;
        }
        if (receipt == WebhookReceipt.ACCEPTED) {
            worker.wakeUp();
        }
        return receipt;
    }

    private List<ScmEvent> parse(ScmConnection connection, WebhookRequest request) {
        ScmProvider provider;
        String secret;
        try {
            provider = providers.get(connection.getType());
            secret = cipher.decrypt(connection.getWebhookSecretEnc());
        } catch (ApiRuntimeException exception) {
            throw denied(connection.getId(), "no usable webhook secret (" + exception.getCode() + ")");
        }
        if (secret == null) {
            throw denied(connection.getId(), "no webhook secret");
        }
        try {
            return provider.parseWebhookEvents(request, secret);
        } catch (WebhookDeniedException exception) {
            throw denied(connection.getId(), exception.getMessage());
        }
    }

    // A signed body of an unused event type, replayed later under another event header (GitHub's
    // pull_request_review as pull_request, say), must be a duplicate: its body hash is kept like a delivery's.
    private void recordIgnored(Long connectionId, String bodyDeliveryId) {
        try {
            transaction.executeWithoutResult(status -> {
                if (!deliveryRepository.existsByConnectionIdAndDeliveryId(connectionId, bodyDeliveryId)) {
                    ScmDelivery delivery = new ScmDelivery();
                    delivery.setConnectionId(connectionId);
                    delivery.setDeliveryId(bodyDeliveryId);
                    delivery.setEventType(IGNORED_EVENT);
                    delivery.setStatus(ScmDeliveryStatus.DONE);
                    delivery.setReceivedAt(Instant.now(clock));
                    deliveryRepository.saveAndFlush(delivery);
                }
            });
        } catch (DataIntegrityViolationException exception) {
            // Recorded by a concurrent copy of the same delivery.
        }
    }

    // A delivery whose events are all known is a duplicate; the ones not seen yet are queued.
    private WebhookReceipt queueAll(Long connectionId, Long repositoryId, List<ScmEvent> events) {
        WebhookReceipt receipt = WebhookReceipt.DUPLICATE;
        for (ScmEvent event : events) {
            if (queue(connectionId, repositoryId, event) == WebhookReceipt.ACCEPTED) {
                receipt = WebhookReceipt.ACCEPTED;
            }
        }
        return receipt;
    }

    private WebhookReceipt queue(Long connectionId, Long repositoryId, ScmEvent event) {
        if (deliveryRepository.existsByConnectionIdAndDeliveryId(connectionId, event.deliveryId())) {
            return WebhookReceipt.DUPLICATE;
        }
        ScmDelivery delivery = new ScmDelivery();
        delivery.setConnectionId(connectionId);
        delivery.setRepositoryId(repositoryId);
        delivery.setDeliveryId(event.deliveryId());
        delivery.setEventType(event.type());
        delivery.setPayload(jsonMapper.writeValueAsString(event));
        delivery.setStatus(ScmDeliveryStatus.PENDING);
        delivery.setReceivedAt(Instant.now(clock));
        deliveryRepository.saveAndFlush(delivery);
        return WebhookReceipt.ACCEPTED;
    }

    private static ApiRuntimeException denied(Long connectionId, String reason) {
        log.warn("SCM webhook for connection {} refused: {}", connectionId, reason);
        return new ApiRuntimeException(HttpStatus.UNAUTHORIZED, Code.UNAUTHENTICATED, "Authentication failed");
    }
}
