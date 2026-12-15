// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmType;

/** One forge: webhook verification and parsing, and the few API calls Kanop makes. */
public interface ScmProvider {

    ScmType type();

    /** Base URL used when a connection does not give one; null for a self-hosted only forge. */
    String defaultBaseUrl();

    /**
     * Verifies the signature on the raw body first (WebhookDeniedException when it fails), then
     * normalizes the delivery. Empty for events Kanop does not use (ping, issues...).
     */
    Optional<ScmEvent> parseWebhook(WebhookRequest request, String webhookSecret);

    /**
     * Every event of a delivery, for a forge whose one delivery can carry several (a Bitbucket push of several
     * refs); each event has its own delivery id. Empty as for parseWebhook.
     */
    default List<ScmEvent> parseWebhookEvents(WebhookRequest request, String webhookSecret) {
        return parseWebhook(request, webhookSecret).stream().toList();
    }

    /** Reads a repository through the forge API; the credential may be null for a public repository. */
    RepoInfo repository(String baseUrl, String apiCredential, String fullPath);

    /** The account with this login (case-insensitive), empty when the forge has none. */
    Optional<ForgeAccount> account(String baseUrl, String apiCredential, String login);

    /**
     * Creates the branch name from the branch from (both plain names). True when created, false when
     * a branch of that name already existed; forge refusals are ApiRuntimeException.
     */
    boolean createBranch(String baseUrl, String apiCredential, String fullPath, String name, String from);

    /** Web page of a branch, from the repository web URL (null when unknown). */
    String branchUrl(String webUrl, String name);

    /** Adds a Markdown comment to a pull request (GitHub, Gitea, Forgejo) or merge request (GitLab). */
    void comment(String baseUrl, String apiCredential, String fullPath, long reviewNumber, String markdown);

    /**
     * One page of the repository's issues, newest first, pull and merge requests left out, without their
     * bodies. An answer over query.maxBytes gives 502 SCM_FORGE_RESPONSE_TOO_LARGE. A forge without issue
     * import answers 409 ISSUE_IMPORT_UNSUPPORTED.
     */
    default IssuePage issues(String baseUrl, String apiCredential, String fullPath, IssueQuery query) {
        throw issueImportUnsupported(type());
    }

    /**
     * One issue by its number, its answer capped at maxBytes; empty when the forge has none or the number is a
     * pull or merge request.
     */
    default Optional<ForgeIssue> issue(String baseUrl, String apiCredential, String fullPath, long number,
                                       int maxBytes) {
        throw issueImportUnsupported(type());
    }

    /** True for a forge whose issue webhooks Kanop reads, so a repository of it can sync its issues. */
    default boolean syncsIssues() {
        return false;
    }

    /** Closes or reopens an issue, for a forge whose syncsIssues() is true. */
    default void setIssueState(String baseUrl, String apiCredential, String fullPath, long number, boolean open) {
        throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ISSUE_SYNC_UNSUPPORTED);
    }

    /** True for a forge that sends no webhook for commit statuses posted through its API: Kanop polls them. */
    default boolean pollsCommitStatuses() {
        return false;
    }

    /** The commit statuses of a commit, for a forge whose pollsCommitStatuses() is true. */
    default CommitStatuses commitStatuses(String baseUrl, String apiCredential, String fullPath, String sha) {
        throw new UnsupportedOperationException(type() + " commit statuses are not polled");
    }

    /** True for a forge whose merged pull or merge requests Kanop reads the changed files of. */
    default boolean listsChangedFiles() {
        return false;
    }

    /**
     * The paths a pull or merge request changed, renamed files under their old and new path, for a forge whose
     * listsChangedFiles() is true. At most maxFiles paths: a larger request gives the first ones.
     */
    default List<String> changedFiles(String baseUrl, String apiCredential, String fullPath, long reviewNumber,
                                      int maxFiles) {
        throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SCM_CHANGED_FILES_UNSUPPORTED,
                "Reading the files of a " + type() + " review is not supported");
    }

    private static ApiRuntimeException issueImportUnsupported(ScmType type) {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.ISSUE_IMPORT_UNSUPPORTED,
                "Importing issues from " + type + " is not supported yet");
    }
}
