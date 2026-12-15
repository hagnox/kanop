// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.tbounsiar.kanop.scm.PayloadSupport.text;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.CiStatus;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.security.Signatures;
import org.tbounsiar.kanop.scm.ForgeHttp.ForgeResponse;
import org.tbounsiar.kanop.scm.ForgeIssue.IssueState;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;
import org.tbounsiar.kanop.scm.ScmEvent.IssueAction;
import org.tbounsiar.kanop.scm.ScmEvent.IssueEvent;
import org.tbounsiar.kanop.scm.ScmEvent.PushEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewState;
import org.tbounsiar.kanop.scm.ScmEvent.ScmCommit;
import org.tbounsiar.kanop.scm.ScmEvent.ScmPusher;
import org.tbounsiar.kanop.scm.ScmEvent.TagEvent;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * gitlab.com and self-managed GitLab, API {base}/api/v4 with a project or group access token.
 * Webhooks: a signing token (Standard Webhooks: webhook-id, webhook-timestamp, webhook-signature
 * "v1,<base64 HMAC-SHA256 of id.timestamp.body>", key = base64 after "whsec_") is verified when the
 * signature header is present; otherwise the X-Gitlab-Token secret token is compared. A connection
 * holding a signing token never accepts the weaker secret-token form.
 */
@Component
public class GitLabProvider implements ScmProvider {

    private static final String SIGNING_TOKEN_PREFIX = "whsec_";
    private static final String REDACTED = "[REDACTED]";

    private final ForgeHttp http;
    private final JsonMapper jsonMapper;
    private final Clock clock;
    private final Duration tolerance;

    public GitLabProvider(ForgeHttp http, JsonMapper jsonMapper, Clock clock, KanopProperties properties) {
        this.http = http;
        this.jsonMapper = jsonMapper;
        this.clock = clock;
        this.tolerance = properties.scm().signatureTolerance();
    }

    @Override
    public ScmType type() {
        return ScmType.GITLAB;
    }

    @Override
    public String defaultBaseUrl() {
        return "https://gitlab.com";
    }

    @Override
    public boolean syncsIssues() {
        return true;
    }

    @Override
    public Optional<ScmEvent> parseWebhook(WebhookRequest request, String webhookSecret) {
        String timestamp = request.header("webhook-timestamp");
        if (timestamp != null && !fresh(timestamp)) {
            throw new WebhookDeniedException("missing or stale timestamp");
        }
        String signature = request.header("webhook-signature");
        if (signature != null) {
            verifySignature(request, webhookSecret, signature, timestamp);
        } else if (webhookSecret.startsWith(SIGNING_TOKEN_PREFIX)) {
            throw new WebhookDeniedException("unsigned request for a signing token");
        } else if (!Signatures.secretMatches(webhookSecret, request.header("X-Gitlab-Token"))) {
            throw new WebhookDeniedException("bad secret token");
        }
        String deliveryId = signature != null ? PayloadSupport.deliveryId(request.header("webhook-id"))
                : request.bodyDeliveryId();
        JsonNode root = PayloadSupport.parse(jsonMapper, request.body());
        String repository = text(root.path("project"), "path_with_namespace");
        String kind = text(root, "object_kind");
        if (repository == null || kind == null) {
            return Optional.empty();
        }
        return switch (kind) {
            case "push" -> push(deliveryId, repository, root);
            case "tag_push" -> tag(deliveryId, repository, root);
            case "merge_request" -> Optional.of(review(deliveryId, repository, root));
            case "pipeline" -> pipeline(deliveryId, repository, root);
            case "issue" -> issue(deliveryId, repository, root);
            default -> Optional.empty();
        };
    }

    @Override
    public RepoInfo repository(String baseUrl, String apiCredential, String fullPath) {
        JsonNode project = http.getJson(projectUrl(baseUrl, fullPath), headers(apiCredential));
        return new RepoInfo(text(project, "id"), text(project, "path_with_namespace"), text(project, "default_branch"),
                PayloadSupport.url(text(project, "web_url")));
    }

    @Override
    public boolean createBranch(String baseUrl, String apiCredential, String fullPath, String name, String from) {
        String branches = projectUrl(baseUrl, fullPath) + "/repository/branches";
        Map<String, String> headers = headers(apiCredential);
        ForgeResponse created = http.exchange(HttpMethod.POST, branches, headers, Map.of("branch", name, "ref", from));
        if (created.ok()) {
            return true;
        }
        // GitLab answers 400 for an existing branch and for an invalid name or base: check which.
        if (created.status() == 400 && http.exchange(HttpMethod.GET,
                branches + "/" + URLEncoder.encode(name, StandardCharsets.UTF_8), headers, null).ok()) {
            return false;
        }
        if (created.status() == 400) {
            http.require(http.exchange(HttpMethod.GET,
                    branches + "/" + URLEncoder.encode(from, StandardCharsets.UTF_8), headers, null));
        }
        http.require(created);
        return true;
    }

    @Override
    public Optional<ForgeAccount> account(String baseUrl, String apiCredential, String login) {
        JsonNode users = http.getJson(http.normalizeBaseUrl(baseUrl) + "/api/v4/users?username="
                + URLEncoder.encode(login, StandardCharsets.UTF_8), headers(apiCredential));
        if (users == null) {
            return Optional.empty();
        }
        for (JsonNode user : users.values()) {
            String username = text(user, "username");
            String id = text(user, "id");
            if (id != null && login.equalsIgnoreCase(username)) {
                return Optional.of(new ForgeAccount(id, username));
            }
        }
        return Optional.empty();
    }

    @Override
    public String branchUrl(String webUrl, String name) {
        return treeUrl(webUrl, name);
    }

    private static String treeUrl(String webUrl, String name) {
        return PayloadSupport.join(webUrl, "/-/tree/" + name);
    }

    @Override
    public boolean listsChangedFiles() {
        return true;
    }

    // The diffs endpoint (GitLab 15.7 and later) pages what the deprecated changes endpoint cut at its limit.
    @Override
    public List<String> changedFiles(String baseUrl, String apiCredential, String fullPath, long reviewNumber,
                                     int maxFiles) {
        String diffs = projectUrl(baseUrl, fullPath) + "/merge_requests/" + reviewNumber + "/diffs?per_page=50&page=";
        return ChangedFiles.collect(50, maxFiles, page -> http.require(http.get(diffs + page, headers(apiCredential),
                ChangedFiles.MAX_PAGE_BYTES)), "new_path", "old_path");
    }

    @Override
    public void comment(String baseUrl, String apiCredential, String fullPath, long reviewNumber, String markdown) {
        http.postJson(projectUrl(baseUrl, fullPath) + "/merge_requests/" + reviewNumber + "/notes",
                headers(apiCredential), Map.of("body", markdown));
    }

    @Override
    public void setIssueState(String baseUrl, String apiCredential, String fullPath, long number, boolean open) {
        http.require(http.exchange(HttpMethod.PUT, projectUrl(baseUrl, fullPath) + "/issues/" + number,
                headers(apiCredential), Map.of("state_event", open ? "reopen" : "close")));
    }

    @Override
    public IssuePage issues(String baseUrl, String apiCredential, String fullPath, IssueQuery query) {
        StringBuilder url = new StringBuilder(projectUrl(baseUrl, fullPath))
                .append("/issues?order_by=created_at&sort=desc&per_page=").append(query.perPage())
                .append("&page=").append(query.page());
        switch (query.state()) {
            case OPEN -> url.append("&state=opened");
            case CLOSED -> url.append("&state=closed");
            case ALL -> { }
        }
        if (query.label() != null) {
            url.append("&labels=").append(URLEncoder.encode(query.label(), StandardCharsets.UTF_8));
        }
        ForgeResponse response = http.get(url.toString(), headers(apiCredential), query.maxBytes());
        List<ForgeIssue> issues = ForgeIssues.page(http.require(response), ForgeIssues.GITLAB, webHost(baseUrl));
        String next = response.header("x-next-page");
        return new IssuePage(issues, next != null && !next.isBlank());
    }

    // GitLab numbers issues by iid within the project; id is instance-wide.
    @Override
    public Optional<ForgeIssue> issue(String baseUrl, String apiCredential, String fullPath, long number,
                                      int maxBytes) {
        ForgeResponse response = http.get(projectUrl(baseUrl, fullPath) + "/issues/" + number,
                headers(apiCredential), maxBytes);
        if (response.status() == 404) {
            return Optional.empty();
        }
        return ForgeIssues.one(http.require(response), ForgeIssues.GITLAB, webHost(baseUrl), number);
    }

    private String webHost(String baseUrl) {
        return URI.create(http.normalizeBaseUrl(baseUrl)).getHost();
    }

    private String projectUrl(String baseUrl, String fullPath) {
        return http.normalizeBaseUrl(baseUrl) + "/api/v4/projects/" + URLEncoder.encode(fullPath, StandardCharsets.UTF_8);
    }

    private static Map<String, String> headers(String apiCredential) {
        return apiCredential == null ? Map.of() : Map.of("PRIVATE-TOKEN", apiCredential);
    }

    private void verifySignature(WebhookRequest request, String secret, String signature, String timestamp) {
        String id = request.header("webhook-id");
        if (id == null || timestamp == null) {
            throw new WebhookDeniedException("incomplete signature headers");
        }
        byte[] key = secret.startsWith(SIGNING_TOKEN_PREFIX)
                ? Signatures.decodeBase64(secret.substring(SIGNING_TOKEN_PREFIX.length()))
                : secret.getBytes(StandardCharsets.UTF_8);
        if (key == null || key.length == 0) {
            throw new WebhookDeniedException("unusable signing token");
        }
        byte[] expected = Signatures.hmac("HmacSHA256", key, (id + "." + timestamp + ".").getBytes(StandardCharsets.UTF_8),
                request.body());
        for (String entry : signature.split(" ")) {
            if (entry.startsWith("v1,") && Signatures.matches(expected, Signatures.decodeBase64(entry.substring(3)))) {
                return;
            }
        }
        throw new WebhookDeniedException("bad signature");
    }

    private boolean fresh(String timestamp) {
        if (!timestamp.matches("[0-9]{1,12}")) {
            return false;
        }
        long age = clock.instant().getEpochSecond() - Long.parseLong(timestamp);
        return Math.abs(age) <= tolerance.toSeconds();
    }

    private static Optional<ScmEvent> push(String deliveryId, String repository, JsonNode root) {
        String branch = PayloadSupport.branch(text(root, "ref"));
        if (branch == null) {
            return Optional.empty();
        }
        String before = text(root, "before");
        String after = text(root, "after");
        // The pusher's address is confirmed by GitLab; a commit address is trusted only when it is the same.
        String pusherEmail = verifiedEmail(text(root, "user_email"));
        String pusherId = text(root, "user_id");
        List<ScmCommit> commits = new ArrayList<>();
        for (JsonNode commit : root.path("commits").values()) {
            if (commits.size() == PayloadSupport.MAX_COMMITS) {
                break;
            }
            JsonNode author = commit.path("author");
            String email = text(author, "email");
            boolean own = pusherEmail != null && pusherEmail.equalsIgnoreCase(email);
            commits.add(new ScmCommit(text(commit, "id"), PayloadSupport.message(commit, "message"),
                    text(author, "name"), email, own,
                    PayloadSupport.url(text(commit, "url")), PayloadSupport.instant(text(commit, "timestamp")),
                    own ? pusherId : null));
        }
        String branchUrl = treeUrl(text(root.path("project"), "web_url"), branch);
        return Optional.of(new PushEvent(deliveryId, repository, branch, before, after,
                PayloadSupport.zeroSha(before), PayloadSupport.zeroSha(after), branchUrl, commits,
                new ScmPusher(text(root, "user_name"), pusherEmail, pusherId)));
    }

    private static Optional<ScmEvent> tag(String deliveryId, String repository, JsonNode root) {
        String tag = PayloadSupport.tag(text(root, "ref"));
        if (tag == null) {
            return Optional.empty();
        }
        String after = text(root, "after");
        boolean created = !PayloadSupport.zeroSha(after);
        return Optional.of(new TagEvent(deliveryId, repository, tag, created,
                created ? PayloadSupport.sha(firstOf(text(root, "checkout_sha"), after)) : null,
                PayloadSupport.join(text(root.path("project"), "web_url"), "/-/tags/" + tag)));
    }

    private static ScmEvent review(String deliveryId, String repository, JsonNode root) {
        JsonNode attributes = root.path("object_attributes");
        String state = text(attributes, "state");
        ReviewState reviewState = "merged".equals(state) ? ReviewState.MERGED
                : "closed".equals(state) ? ReviewState.CLOSED : ReviewState.OPEN;
        String action = text(attributes, "action");
        // "user" is whoever triggered the hook: it is the author only on the opening event.
        JsonNode user = root.path("user");
        boolean opened = "open".equals(action);
        String email = opened ? verifiedEmail(text(user, "email")) : null;
        return new ReviewEvent(deliveryId, repository, attributes.path("iid").asLong(0),
                PayloadSupport.message(attributes, "title"), text(attributes, "source_branch"),
                text(attributes, "target_branch"), reviewState, action, PayloadSupport.url(text(attributes, "url")),
                opened ? text(user, "name") : null, email, email != null,
                PayloadSupport.instant(text(attributes, "updated_at")), opened ? text(user, "id") : null,
                PayloadSupport.sha(text(attributes.path("last_commit"), "id")));
    }

    // Confidential issues (their own hook, same payload) are left out: their texts are not for every member.
    private static Optional<ScmEvent> issue(String deliveryId, String repository, JsonNode root) {
        JsonNode attributes = root.path("object_attributes");
        IssueAction action = switch (String.valueOf(text(attributes, "action"))) {
            case "open" -> IssueAction.OPENED;
            case "update" -> IssueAction.EDITED;
            case "close" -> IssueAction.CLOSED;
            case "reopen" -> IssueAction.REOPENED;
            default -> null;
        };
        if (action == null || attributes.path("confidential").asBoolean(false)
                || !attributes.path("iid").isIntegralNumber()) {
            return Optional.empty();
        }
        List<String> labels = new ArrayList<>();
        for (JsonNode label : root.path("labels").values()) {
            String title = text(label, "title");
            if (title != null) {
                labels.add(title);
            }
        }
        // The hook names who acted, not the author: the author's login is known only when they opened it.
        String login = action == IssueAction.OPENED ? text(root.path("user"), "username") : null;
        ForgeIssue issue = new ForgeIssue(text(attributes, "id"), attributes.path("iid").asLong(),
                text(attributes, "title"), text(attributes, "description"),
                "closed".equals(text(attributes, "state")) ? IssueState.CLOSED : IssueState.OPEN, labels, login,
                text(attributes, "author_id"), text(attributes, "url"),
                PayloadSupport.instant(text(attributes, "created_at")),
                PayloadSupport.instant(text(attributes, "updated_at")));
        return Optional.of(new IssueEvent(deliveryId, repository, action, issue, false));
    }

    // All pipelines of a commit are one source: a newer pipeline (higher id) replaces the result of an older one.
    private static Optional<ScmEvent> pipeline(String deliveryId, String repository, JsonNode root) {
        JsonNode attributes = root.path("object_attributes");
        String sha = PayloadSupport.sha(text(attributes, "sha"));
        long id = attributes.path("id").asLong(0);
        CiStatus status = switch (String.valueOf(text(attributes, "status"))) {
            case "created", "waiting_for_resource", "preparing", "pending", "scheduled", "manual" -> CiStatus.PENDING;
            case "running" -> CiStatus.RUNNING;
            case "success" -> CiStatus.SUCCESS;
            case "failed" -> CiStatus.FAILED;
            case "canceled", "canceling", "skipped" -> CiStatus.CANCELLED;
            default -> null;
        };
        if (sha == null || id <= 0 || status == null) {
            return Optional.empty();
        }
        String url = PayloadSupport.url(text(attributes, "url"));
        return Optional.of(new CiEvent(deliveryId, repository, sha, "pipeline", id, status,
                url != null ? url : PayloadSupport.join(text(root.path("project"), "web_url"), "/-/pipelines/" + id),
                null));
    }

    private static String verifiedEmail(String email) {
        return email == null || email.equals(REDACTED) || !email.contains("@") ? null : email.toLowerCase(Locale.ROOT);
    }

    private static String firstOf(String... values) {
        for (String value : values) {
            if (value != null) {
                return value;
            }
        }
        return null;
    }
}
