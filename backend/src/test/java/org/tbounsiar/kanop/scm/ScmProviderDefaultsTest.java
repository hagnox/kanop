// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.scm.IssueQuery.IssueFilter;

// A provider written before issue import (or for a forge without it) keeps compiling and refuses clearly.
class ScmProviderDefaultsTest {

    private final ScmProvider provider = new ScmProvider() {

        @Override
        public ScmType type() {
            return ScmType.BITBUCKET_CLOUD;
        }

        @Override
        public String defaultBaseUrl() {
            return "https://bitbucket.example.test";
        }

        @Override
        public Optional<ScmEvent> parseWebhook(WebhookRequest request, String webhookSecret) {
            return Optional.empty();
        }

        @Override
        public RepoInfo repository(String baseUrl, String apiCredential, String fullPath) {
            return null;
        }

        @Override
        public Optional<ForgeAccount> account(String baseUrl, String apiCredential, String login) {
            return Optional.empty();
        }

        @Override
        public boolean createBranch(String baseUrl, String apiCredential, String fullPath, String name, String from) {
            return false;
        }

        @Override
        public String branchUrl(String webUrl, String name) {
            return null;
        }

        @Override
        public void comment(String baseUrl, String apiCredential, String fullPath, long reviewNumber, String markdown) {
        }
    };

    @Test
    void listingIssuesIsRefusedByDefault() {
        assertThatThrownBy(() -> provider.issues("https://bitbucket.example.test", null, "org/repo",
                new IssueQuery(IssueFilter.OPEN, null, 1, 20, 1024)))
                .isInstanceOfSatisfying(ApiRuntimeException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo(Code.ISSUE_IMPORT_UNSUPPORTED);
                });
    }

    @Test
    void readingAnIssueIsRefusedByDefault() {
        assertThatThrownBy(() -> provider.issue("https://bitbucket.example.test", null, "org/repo", 1, 1024))
                .isInstanceOfSatisfying(ApiRuntimeException.class,
                        exception -> assertThat(exception.getCode())
                                .isEqualTo(Code.ISSUE_IMPORT_UNSUPPORTED));
    }
}
