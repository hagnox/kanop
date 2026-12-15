// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.model.CiStatus;

/**
 * A webhook delivery reduced to what Kanop uses, whatever the forge. Stored as JSON in scm_delivery
 * until processed. Branch, tag and review names are plain names (no refs/heads/ prefix).
 */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "event")
@JsonSubTypes({
        @JsonSubTypes.Type(value = ScmEvent.PushEvent.class, name = "push"),
        @JsonSubTypes.Type(value = ScmEvent.BranchEvent.class, name = "branch"),
        @JsonSubTypes.Type(value = ScmEvent.TagEvent.class, name = "tag"),
        @JsonSubTypes.Type(value = ScmEvent.ReviewEvent.class, name = "review"),
        @JsonSubTypes.Type(value = ScmEvent.CiEvent.class, name = "ci"),
        @JsonSubTypes.Type(value = ScmEvent.IssueEvent.class, name = "issue")})
public sealed interface ScmEvent {

    String deliveryId();

    String repositoryPath();

    /** Short name stored in scm_delivery.event_type. */
    @JsonIgnore
    String type();

    /**
     * A commit as sent by the forge; emailVerified when the forge tied the address to one of its accounts.
     * accountId: the forge account the commit is tied to (the authenticated pusher's own commit), else null.
     */
    record ScmCommit(String sha, String message, String authorName, String authorEmail, boolean emailVerified,
                     String url, Instant timestamp, String accountId) {
    }

    /**
     * Who pushed (or created a branch); email only when the forge ties that address to the account, else null.
     * accountId is the forge's id of the authenticated account (null for deliveries queued before it was read).
     */
    record ScmPusher(String name, String email, String accountId) {
    }

    /** pusher is null when the forge did not name one (or for deliveries queued before it was read). */
    record PushEvent(String deliveryId, String repositoryPath, String branch, String before, String after,
                     boolean created, boolean deleted, String branchUrl, List<ScmCommit> commits, ScmPusher pusher)
            implements ScmEvent {

        @Override
        public String type() {
            return "push";
        }
    }

    record BranchEvent(String deliveryId, String repositoryPath, String name, boolean created, String url,
                       ScmPusher sender) implements ScmEvent {

        @Override
        public String type() {
            return "branch";
        }
    }

    /** url: the tag's page on the forge (null for deliveries queued before it was read). */
    record TagEvent(String deliveryId, String repositoryPath, String name, boolean created, String sha, String url)
            implements ScmEvent {

        @Override
        public String type() {
            return "tag";
        }
    }

    /** headSha: the review's head commit (null for deliveries queued before it was read). */
    record ReviewEvent(String deliveryId, String repositoryPath, long number, String title, String sourceBranch,
                       String targetBranch, ReviewState state, String action, String url, String authorName,
                       String authorEmail, boolean emailVerified, Instant updatedAt, String authorAccountId,
                       String headSha)
            implements ScmEvent {

        @Override
        public String type() {
            return "review";
        }
    }

    /**
     * A CI result for a commit. source names what reported it (a status context, a check suite app, the
     * GitLab pipelines); runId (GitLab pipeline id) or reportedAt orders the results of one source.
     */
    record CiEvent(String deliveryId, String repositoryPath, String sha, String source, Long runId, CiStatus status,
                   String url, Instant reportedAt) implements ScmEvent {

        @Override
        public String type() {
            return "ci";
        }
    }

    /**
     * An issue opened, edited, closed or reopened, for the issue sync. Its texts are the forge's and its url is
     * not checked yet (see {@link ForgeIssue#onHost}). notPlanned: closed as not planned (GitHub), not done.
     */
    record IssueEvent(String deliveryId, String repositoryPath, IssueAction action, ForgeIssue issue,
                      boolean notPlanned) implements ScmEvent {

        @Override
        public String type() {
            return "issue";
        }
    }

    enum ReviewState {
        OPEN, MERGED, CLOSED
    }

    enum IssueAction {
        OPENED, EDITED, CLOSED, REOPENED
    }
}
