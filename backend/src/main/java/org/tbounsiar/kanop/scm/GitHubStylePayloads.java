// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.tbounsiar.kanop.scm.PayloadSupport.text;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.tbounsiar.kanop.api.model.CiStatus;
import org.tbounsiar.kanop.config.security.Signatures;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;
import org.tbounsiar.kanop.scm.ScmEvent.IssueAction;
import org.tbounsiar.kanop.scm.ScmEvent.IssueEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewState;
import org.tbounsiar.kanop.scm.ScmEvent.ScmCommit;
import tools.jackson.databind.JsonNode;

/**
 * The parts of GitHub's webhook format that Gitea and Forgejo copy: the X-Hub-Signature-256 header, push
 * commits, pull_request and status payloads.
 */
final class GitHubStylePayloads {

    private static final String SIGNATURE_PREFIX = "sha256=";

    private GitHubStylePayloads() {
    }

    /** X-Hub-Signature-256: "sha256=" + hex HMAC-SHA256 of the raw body with the webhook secret. */
    static void verifySignature(WebhookRequest request, String webhookSecret) {
        verifySignature(request, webhookSecret, "X-Hub-Signature-256");
    }

    /** The same signature under another header (Bitbucket Cloud sends it as X-Hub-Signature). */
    static void verifySignature(WebhookRequest request, String webhookSecret, String header) {
        String signature = request.header(header);
        if (signature == null || !signature.startsWith(SIGNATURE_PREFIX)) {
            throw new WebhookDeniedException("missing signature");
        }
        byte[] expected = Signatures.hmac("HmacSHA256", webhookSecret.getBytes(StandardCharsets.UTF_8),
                request.body());
        if (!Signatures.matches(expected, Signatures.decodeHex(signature.substring(SIGNATURE_PREFIX.length())))) {
            throw new WebhookDeniedException("bad signature");
        }
    }

    /**
     * trustEmail: whether the forge ties a commit's author.username to an address it has verified. GitHub does;
     * Gitea and Forgejo match any activated address of the account, and they activate an added address without
     * proof unless REGISTER_EMAIL_CONFIRM is on, so there only the account id of the pusher counts.
     */
    static List<ScmCommit> commits(JsonNode root, String pusher, String pusherId, boolean trustEmail) {
        List<ScmCommit> commits = new ArrayList<>();
        for (JsonNode commit : root.path("commits").values()) {
            if (commits.size() == PayloadSupport.MAX_COMMITS) {
                break;
            }
            // The id goes into links, URLs and the status poller: a commit without a valid one is left out.
            String sha = PayloadSupport.sha(text(commit, "id"));
            if (sha == null) {
                continue;
            }
            JsonNode author = commit.path("author");
            boolean own = byPusher(author, pusher);
            commits.add(new ScmCommit(sha, PayloadSupport.message(commit, "message"),
                    text(author, "name"), text(author, "email"), own && trustEmail,
                    PayloadSupport.url(text(commit, "url")), PayloadSupport.instant(text(commit, "timestamp")),
                    own ? pusherId : null));
        }
        return commits;
    }

    // author.username only says the address belongs to some account: anyone can commit under a member's
    // address and the forge still names that account. Only the authenticated pusher's own commits are trusted.
    private static boolean byPusher(JsonNode author, String pusher) {
        String username = text(author, "username");
        return username != null && username.equalsIgnoreCase(pusher);
    }

    // The push payload's "pusher.email" is not tied to the account; a commit authored by the pusher's own account is.
    static String pusherEmail(JsonNode root, String pusher) {
        List<JsonNode> candidates = new ArrayList<>(root.path("commits").values());
        candidates.add(root.path("head_commit"));
        return candidates.stream().map(commit -> commit.path("author"))
                .filter(author -> byPusher(author, pusher) && text(author, "email") != null)
                .map(author -> text(author, "email")).findFirst().orElse(null);
    }

    static ScmEvent review(String deliveryId, String repository, JsonNode root) {
        JsonNode pull = root.path("pull_request");
        ReviewState state = pull.path("merged").asBoolean(false) ? ReviewState.MERGED
                : "closed".equals(text(pull, "state")) ? ReviewState.CLOSED : ReviewState.OPEN;
        long number = pull.path("number").asLong(root.path("number").asLong(0));
        return new ReviewEvent(deliveryId, repository, number, PayloadSupport.message(pull, "title"),
                text(pull.path("head"), "ref"), text(pull.path("base"), "ref"), state, text(root, "action"),
                PayloadSupport.url(text(pull, "html_url")), text(pull.path("user"), "login"), null, false,
                PayloadSupport.instant(text(pull, "updated_at")), text(pull.path("user"), "id"),
                PayloadSupport.sha(text(pull.path("head"), "sha")));
    }

    /** An issues event; other actions (labeled, assigned, deleted...) are not followed. */
    static Optional<ScmEvent> issue(String deliveryId, String repository, JsonNode root) {
        IssueAction action = switch (String.valueOf(text(root, "action"))) {
            case "opened" -> IssueAction.OPENED;
            case "edited" -> IssueAction.EDITED;
            case "closed" -> IssueAction.CLOSED;
            case "reopened" -> IssueAction.REOPENED;
            default -> null;
        };
        if (action == null) {
            return Optional.empty();
        }
        JsonNode item = root.path("issue");
        return ForgeIssues.unchecked(item, ForgeIssues.GITHUB).map(issue -> new IssueEvent(deliveryId, repository,
                action, issue, "not_planned".equals(text(item, "state_reason"))));
    }

    /** A commit status reported by a CI through the statuses API, one source per context. */
    static Optional<ScmEvent> status(String deliveryId, String repository, JsonNode root) {
        return commitStatus(deliveryId, repository, PayloadSupport.sha(text(root, "sha")), root,
                text(root, "state"), null);
    }

    /**
     * One commit status: the "state" of a webhook payload or the "status" of a Gitea API answer. runId, when
     * given, is the forge's status id (statuses are never edited, a new one replaces the previous of its
     * context), which orders two statuses reported within the same second.
     */
    static Optional<ScmEvent> commitStatus(String deliveryId, String repository, String sha, JsonNode root,
                                           String state, Long runId) {
        String context = text(root, "context");
        CiStatus status = switch (String.valueOf(state)) {
            case "pending" -> CiStatus.PENDING;
            case "success" -> CiStatus.SUCCESS;
            // "warning" is Gitea's: the CI asks for a look, so it is not shown as a success.
            case "failure", "error", "warning" -> CiStatus.FAILED;
            default -> null;
        };
        if (sha == null || context == null || status == null) {
            return Optional.empty();
        }
        return Optional.of(new CiEvent(deliveryId, repository, sha, PayloadSupport.source("status", context), runId,
                status, PayloadSupport.url(text(root, "target_url")),
                PayloadSupport.instant(text(root, "updated_at"))));
    }
}
