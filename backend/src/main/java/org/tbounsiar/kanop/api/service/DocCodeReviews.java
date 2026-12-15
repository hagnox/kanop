// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.DocPageCodeLink;
import org.tbounsiar.kanop.api.model.DocPageReview;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.repository.DocPageCodeLinkRepository;
import org.tbounsiar.kanop.api.repository.DocPageReviewRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewState;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Flags the linked pages a merged review touched, from the delivery worker (no caller identity). Only a review merged
 * into the repository's default branch counts, and only in projects where the doc-code-links app is active. The
 * changed files come from the forge outside any transaction; any failure is logged and never fails the delivery.
 */
@Slf4j
@Service
public class DocCodeReviews {

    /** GitHub lists at most 3000 files of a pull request; the other forges are read up to the same count. */
    static final int MAX_FILES = 3000;

    private final ScmRepositoryRepository repositoryRepository;
    private final DocPageCodeLinkRepository linkRepository;
    private final DocPageReviewRepository reviewRepository;
    private final ProjectApps apps;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final Clock clock;
    private final TransactionTemplate transaction;
    private final TransactionTemplate readOnly;

    public DocCodeReviews(ScmRepositoryRepository repositoryRepository, DocPageCodeLinkRepository linkRepository,
                          DocPageReviewRepository reviewRepository, ProjectApps apps, ScmProviders providers,
                          ScmSecretCipher cipher, Clock clock, PlatformTransactionManager transactions) {
        this.repositoryRepository = repositoryRepository;
        this.linkRepository = linkRepository;
        this.reviewRepository = reviewRepository;
        this.apps = apps;
        this.providers = providers;
        this.cipher = cipher;
        this.clock = clock;
        this.transaction = new TransactionTemplate(transactions);
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
    }

    private record Request(ScmType type, String baseUrl, String credential, String fullPath, Set<Long> linkIds) {

        @Override
        public String toString() {
            return "Request[" + fullPath + "]";
        }
    }

    public void apply(Long repositoryId, ReviewEvent review) {
        if (review.state() != ReviewState.MERGED) {
            return;
        }
        try {
            Request request = readOnly.execute(status -> prepare(repositoryId, review));
            if (request == null) {
                return;
            }
            List<String> files = providers.get(request.type()).changedFiles(request.baseUrl(), request.credential(),
                    request.fullPath(), review.number(), MAX_FILES);
            Integer flagged = transaction.execute(status -> flag(repositoryId, request.linkIds(), review, files));
            log.debug("Review {} of repository {} flagged {} pages", review.number(), repositoryId, flagged);
        } catch (ApiRuntimeException exception) {
            log.warn("Pages linked to repository {} not checked for review {}: {}", repositoryId, review.number(),
                    exception.getCode());
        } catch (RuntimeException exception) {
            log.warn("Pages linked to repository {} not checked for review {}: {}", repositoryId, review.number(),
                    exception.getClass().getSimpleName());
        }
    }

    // Null when no page can be flagged, so the forge is not called for nothing.
    private Request prepare(Long repositoryId, ReviewEvent review) {
        ScmRepository repository = repositoryRepository.findById(repositoryId).orElse(null);
        if (repository == null || repository.getDefaultBranch() == null
                || !repository.getDefaultBranch().equals(review.targetBranch())) {
            return null;
        }
        Map<Long, Boolean> active = new HashMap<>();
        Set<Long> linkIds = new HashSet<>();
        for (DocPageCodeLink link : linkRepository.findByRepositoryId(repositoryId)) {
            Long projectId = link.getPage().getProject().getId();
            if (active.computeIfAbsent(projectId, id -> apps.isActive(id, DocCodeLinksApp.ID))) {
                linkIds.add(link.getId());
            }
        }
        if (!linkIds.isEmpty()) {
            reviewRepository.findLinksWithReview(linkIds, review.number()).forEach(linkIds::remove);
        }
        if (linkIds.isEmpty()) {
            return null;
        }
        ScmConnection connection = repository.getConnection();
        return new Request(connection.getType(), connection.getBaseUrl(),
                cipher.decrypt(connection.getApiCredentialEnc()), repository.getFullPath(), linkIds);
    }

    // The links are read again: one may have been removed, changed or its app turned off during the forge call.
    private int flag(Long repositoryId, Set<Long> linkIds, ReviewEvent review, List<String> files) {
        Instant now = Instant.now(clock);
        int flagged = 0;
        for (DocPageCodeLink link : linkRepository.findAllById(linkIds)) {
            if (link.getRepository().getId().equals(repositoryId) && DocCodePaths.touches(link.getPaths(), files)
                    && apps.isActive(link.getPage().getProject().getId(), DocCodeLinksApp.ID)) {
                flagged += reviewRepository.insertIfAbsent(link.getId(), review.number(), title(review.title()),
                        review.url(), review.updatedAt(), now);
            }
        }
        return flagged;
    }

    private static String title(String title) {
        return title == null || title.length() <= DocPageReview.MAX_TITLE_LENGTH ? title
                : title.substring(0, DocPageReview.MAX_TITLE_LENGTH);
    }
}
