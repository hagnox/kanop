// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.DocPageCodeLinkDto;
import org.tbounsiar.kanop.api.dto.DocPageReviewDto;
import org.tbounsiar.kanop.api.dto.DocPageToReviewDto;
import org.tbounsiar.kanop.api.dto.SetDocPageCodeLinkRequest;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageCodeLink;
import org.tbounsiar.kanop.api.model.DocPageReview;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.repository.DocPageCodeLinkRepository;
import org.tbounsiar.kanop.api.repository.DocPageReviewRepository;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.scm.ScmProviders;

/**
 * Links between project pages and code, and the reviews merged changes leave on them. Setting a link needs the
 * doc-code-links app active; reading, removing a link and marking a page reviewed do not, so the data stays usable
 * while the app is off.
 */
@Service
@RequiredArgsConstructor
public class DocCodeLinkService {

    private final DocPages pages;
    private final DocPageCodeLinkRepository linkRepository;
    private final DocPageReviewRepository reviewRepository;
    private final ScmRepositoryRepository repositoryRepository;
    private final UserRepository userRepository;
    private final ScmProviders providers;
    private final ProjectApps apps;
    private final Clock clock;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public DocPageCodeLinkDto get(Long projectId, Long pageId) {
        DocPage page = pages.find(projectId, pageId);
        return linkRepository.findByPageId(page.getId()).map(this::toDto).orElseGet(() -> unlinked(page));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public DocPageCodeLinkDto set(Long projectId, Long pageId, SetDocPageCodeLinkRequest request) {
        pages.lockProject(projectId);
        DocPage page = pages.find(projectId, pageId);
        apps.requireActive(projectId, DocCodeLinksApp.ID);
        ScmRepository repository = repositoryRepository.findByIdAndProjectId(request.repositoryId(), projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_REPOSITORY_NOT_FOUND));
        if (!providers.get(repository.getConnection().getType()).listsChangedFiles()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SCM_CHANGED_FILES_UNSUPPORTED,
                    "Pages can be linked to GitHub, GitLab, Gitea and Forgejo repositories only");
        }
        List<String> paths = DocCodePaths.normalize(request.paths());
        DocPageCodeLink link = linkRepository.findByPageId(page.getId()).orElseGet(() -> {
            DocPageCodeLink created = new DocPageCodeLink();
            created.setPage(page);
            return created;
        });
        // The reviews are numbered per repository: those of another repository mean nothing for the new one.
        if (link.getId() != null && !link.getRepository().getId().equals(repository.getId())) {
            reviewRepository.deleteByLinkId(link.getId());
        }
        link.setRepository(repository);
        link.getPaths().clear();
        link.getPaths().addAll(paths);
        link.setUpdatedBy(userRepository.getReferenceById(CurrentUser.id()));
        return toDto(linkRepository.saveAndFlush(link));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long pageId) {
        pages.lockProject(projectId);
        DocPage page = pages.find(projectId, pageId);
        linkRepository.findByPageId(page.getId()).ifPresent(linkRepository::delete);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    @Transactional
    public DocPageCodeLinkDto markReviewed(Long projectId, Long pageId) {
        DocPage page = pages.find(projectId, pageId);
        return linkRepository.findByPageId(page.getId()).map(link -> {
            Instant now = Instant.now(clock);
            for (DocPageReview review : reviewRepository.findPending(link.getId())) {
                review.setReviewedAt(now);
                review.setReviewedBy(userRepository.getReferenceById(CurrentUser.id()));
            }
            reviewRepository.flush();
            return toDto(link);
        }).orElseGet(() -> unlinked(page));
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<DocPageToReviewDto> toReview(Long projectId) {
        Map<Long, List<DocPageReview>> byLink = new LinkedHashMap<>();
        for (DocPageReview review : reviewRepository.findPendingInProject(projectId)) {
            byLink.computeIfAbsent(review.getLink().getId(), id -> new ArrayList<>()).add(review);
        }
        return byLink.values().stream().map(reviews -> {
            DocPageCodeLink link = reviews.getFirst().getLink();
            DocPage page = link.getPage();
            ScmRepository repository = link.getRepository();
            return new DocPageToReviewDto(page.getId(), page.getUid(), DocPages.reference(page),
                    page.getTitle(), repository.getId(), repository.getFullPath(), repository.getWebUrl(),
                    reviews.stream().map(DocCodeLinkService::toDto).toList());
        }).toList();
    }

    private DocPageCodeLinkDto toDto(DocPageCodeLink link) {
        List<DocPageReviewDto> reviews = reviewRepository.findPending(link.getId()).stream()
                .map(DocCodeLinkService::toDto).toList();
        ScmRepository repository = link.getRepository();
        return new DocPageCodeLinkDto(link.getPage().getId(), repository.getId(), repository.getFullPath(),
                repository.getWebUrl(), List.copyOf(link.getPaths()), !reviews.isEmpty(), reviews,
                link.getUpdatedAt(), link.getUpdatedBy() == null ? null : UserSummaryDto.of(link.getUpdatedBy()));
    }

    private static DocPageCodeLinkDto unlinked(DocPage page) {
        return new DocPageCodeLinkDto(page.getId(), null, null, null, List.of(), false, List.of(), null, null);
    }

    static DocPageReviewDto toDto(DocPageReview review) {
        return new DocPageReviewDto(review.getId(), review.getReviewNumber(), review.getTitle(), review.getUrl(),
                review.getMergedAt(), review.getCreatedAt());
    }
}
