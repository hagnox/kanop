// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.service.DevLinkRecorder.ReviewToComment;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Posts the "linked to <product name>" comment on a pull or merge request, from the delivery worker after the
 * links were committed (no caller identity: the project enabled comment_on_reviews). The claim was
 * recorded before, so a failure is logged and never retried: at most one comment per review.
 */
@Slf4j
@Service
public class ReviewCommenter {

    private final ScmRepositoryRepository repositoryRepository;
    private final StoryRepository storyRepository;
    private final ScmSettingsService settingsService;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final PublicLinks links;
    private final BrandingStore branding;
    private final TransactionTemplate readOnly;

    public ReviewCommenter(ScmRepositoryRepository repositoryRepository, StoryRepository storyRepository,
                           ScmSettingsService settingsService, ScmProviders providers, ScmSecretCipher cipher,
                           PublicLinks links, BrandingStore branding, PlatformTransactionManager transactions) {
        this.repositoryRepository = repositoryRepository;
        this.storyRepository = storyRepository;
        this.settingsService = settingsService;
        this.providers = providers;
        this.cipher = cipher;
        this.links = links;
        this.branding = branding;
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
    }

    private record Comment(ScmType type, String baseUrl, String credential, String fullPath, String markdown) {

        @Override
        public String toString() {
            return "Comment[" + fullPath + "]";
        }
    }

    public void post(ReviewToComment review) {
        Comment comment;
        try {
            comment = readOnly.execute(status -> prepare(review));
        } catch (ApiRuntimeException exception) {
            log.warn("Review comment on repository {} not prepared: {}", review.repositoryId(), exception.getCode());
            return;
        }
        if (comment == null) {
            return;
        }
        try {
            providers.get(comment.type()).comment(comment.baseUrl(), comment.credential(), comment.fullPath(),
                    review.reviewNumber(), comment.markdown());
        } catch (ApiRuntimeException exception) {
            log.warn("Review comment on repository {} failed: {}", review.repositoryId(), exception.getCode());
        }
    }

    private Comment prepare(ReviewToComment review) {
        ScmRepository repository = repositoryRepository.findById(review.repositoryId()).orElse(null);
        if (repository == null) {
            return null;
        }
        List<Story> stories = storyRepository.findAllById(review.storyIds());
        if (stories.isEmpty()) {
            return null;
        }
        // Never the story name: whoever opens the review chooses the references and every reader of the review sees
        // the comment (anyone on a public repository); the link needs a Kanop sign-in with access to the project.
        StringBuilder markdown = new StringBuilder("Linked to " + branding.loaded().productName() + ":\n");
        for (Story story : stories) {
            Long projectId = story.getProject().getId();
            markdown.append("- [").append(settingsService.storyReference(projectId, story.getUid())).append("](")
                    .append(links.story(projectId, story.getId())).append(")\n");
        }
        ScmConnection connection = repository.getConnection();
        return new Comment(connection.getType(), connection.getBaseUrl(), cipher.decrypt(connection.getApiCredentialEnc()),
                repository.getFullPath(), markdown.toString());
    }
}
