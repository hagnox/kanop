// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.tbounsiar.kanop.scm.PayloadSupport.text;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriUtils;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.CiStatus;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.scm.ForgeHttp.ForgeResponse;
import org.tbounsiar.kanop.scm.ScmEvent.BranchEvent;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;
import org.tbounsiar.kanop.scm.ScmEvent.PushEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ScmCommit;
import org.tbounsiar.kanop.scm.ScmEvent.ScmPusher;
import org.tbounsiar.kanop.scm.ScmEvent.TagEvent;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * GitHub.com and GitHub Enterprise Server. Webhooks are signed with X-Hub-Signature-256 (hex
 * HMAC-SHA256 of the raw body with the webhook secret); the API is api.github.com for github.com and
 * {base}/api/v3 otherwise, authenticated with a fine-grained personal access token.
 */
@Component
@RequiredArgsConstructor
public class GitHubProvider implements ScmProvider {

    private final ForgeHttp http;
    private final JsonMapper jsonMapper;

    @Override
    public ScmType type() {
        return ScmType.GITHUB;
    }

    @Override
    public String defaultBaseUrl() {
        return "https://github.com";
    }

    @Override
    public boolean syncsIssues() {
        return true;
    }

    @Override
    public Optional<ScmEvent> parseWebhook(WebhookRequest request, String webhookSecret) {
        GitHubStylePayloads.verifySignature(request, webhookSecret);
        String deliveryId = request.bodyDeliveryId();
        String event = request.header("X-GitHub-Event");
        // Gitea and Forgejo also send X-GitHub-Event, but their payloads do not follow GitHub's trust rules.
        if (event == null || request.header("X-Gitea-Event") != null || request.header("X-Forgejo-Event") != null) {
            return Optional.empty();
        }
        JsonNode root = PayloadSupport.parse(jsonMapper, request.body());
        String repository = text(root.path("repository"), "full_name");
        if (repository == null) {
            return Optional.empty();
        }
        return switch (event) {
            case "push" -> push(deliveryId, repository, root);
            case "create", "delete" -> created(deliveryId, repository, root, event.equals("create"));
            case "pull_request" -> Optional.of(GitHubStylePayloads.review(deliveryId, repository, root));
            case "status" -> GitHubStylePayloads.status(deliveryId, repository, root);
            case "check_suite" -> checkSuite(deliveryId, repository, root);
            case "issues" -> GitHubStylePayloads.issue(deliveryId, repository, root);
            default -> Optional.empty();
        };
    }

    @Override
    public RepoInfo repository(String baseUrl, String apiCredential, String fullPath) {
        if (fullPath.split("/").length != 2) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "A GitHub repository path is owner/name");
        }
        JsonNode repo = http.getJson(apiUrl(http.normalizeBaseUrl(baseUrl)) + "/repos/" + fullPath, headers(apiCredential));
        return new RepoInfo(text(repo, "id"), text(repo, "full_name"), text(repo, "default_branch"),
                PayloadSupport.url(text(repo, "html_url")));
    }

    @Override
    public Optional<ForgeAccount> account(String baseUrl, String apiCredential, String login) {
        ForgeResponse response = http.exchange(HttpMethod.GET, apiUrl(http.normalizeBaseUrl(baseUrl)) + "/users/"
                + UriUtils.encodePathSegment(login, StandardCharsets.UTF_8), headers(apiCredential), null);
        if (response.status() == 404) {
            return Optional.empty();
        }
        JsonNode user = http.require(response);
        String id = text(user, "id");
        return id == null ? Optional.empty() : Optional.of(new ForgeAccount(id, text(user, "login")));
    }

    @Override
    public boolean createBranch(String baseUrl, String apiCredential, String fullPath, String name, String from) {
        String repo = apiUrl(http.normalizeBaseUrl(baseUrl)) + "/repos/" + fullPath;
        Map<String, String> headers = headers(apiCredential);
        JsonNode base = http.getJson(repo + "/git/ref/heads/" + PayloadSupport.segments(from), headers);
        String sha = text(base.path("object"), "sha");
        if (sha == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_GATEWAY, Code.SCM_FORGE_UNAVAILABLE,
                    "The forge did not give the base branch commit");
        }
        ForgeResponse created = http.exchange(HttpMethod.POST, repo + "/git/refs", headers,
                Map.of("ref", "refs/heads/" + name, "sha", sha));
        if (created.ok()) {
            return true;
        }
        // 422 also covers invalid names: only an existing branch counts as "already there".
        if (created.status() == 422
                && http.exchange(HttpMethod.GET, repo + "/git/ref/heads/" + PayloadSupport.segments(name), headers, null).ok()) {
            return false;
        }
        http.require(created);
        return true;
    }

    @Override
    public String branchUrl(String webUrl, String name) {
        return treeUrl(webUrl, name);
    }

    private static String tagUrl(JsonNode root, String name) {
        return PayloadSupport.join(text(root.path("repository"), "html_url"), "/releases/tag/" + name);
    }

    private static String treeUrl(String webUrl, String name) {
        return PayloadSupport.join(webUrl, "/tree/" + name);
    }

    @Override
    public void comment(String baseUrl, String apiCredential, String fullPath, long reviewNumber, String markdown) {
        http.postJson(apiUrl(http.normalizeBaseUrl(baseUrl)) + "/repos/" + fullPath + "/issues/" + reviewNumber
                + "/comments", headers(apiCredential), Map.of("body", markdown));
    }

    @Override
    public boolean listsChangedFiles() {
        return true;
    }

    @Override
    public List<String> changedFiles(String baseUrl, String apiCredential, String fullPath, long reviewNumber,
                                     int maxFiles) {
        String files = apiUrl(http.normalizeBaseUrl(baseUrl)) + "/repos/" + PayloadSupport.segments(fullPath)
                + "/pulls/" + reviewNumber + "/files?per_page=100&page=";
        return ChangedFiles.collect(100, maxFiles, page -> http.require(http.get(files + page, headers(apiCredential),
                ChangedFiles.MAX_PAGE_BYTES)), "filename", "previous_filename");
    }

    @Override
    public void setIssueState(String baseUrl, String apiCredential, String fullPath, long number, boolean open) {
        http.require(http.exchange(HttpMethod.PATCH, apiUrl(http.normalizeBaseUrl(baseUrl)) + "/repos/"
                + PayloadSupport.segments(fullPath) + "/issues/" + number, headers(apiCredential),
                Map.of("state", open ? "open" : "closed")));
    }

    @Override
    public IssuePage issues(String baseUrl, String apiCredential, String fullPath, IssueQuery query) {
        String base = http.normalizeBaseUrl(baseUrl);
        StringBuilder url = new StringBuilder(apiUrl(base)).append("/repos/").append(PayloadSupport.segments(fullPath))
                .append("/issues?state=").append(query.state().name().toLowerCase(Locale.ROOT))
                .append("&sort=created&direction=desc&per_page=").append(query.perPage()).append("&page=").append(query.page());
        if (query.label() != null) {
            url.append("&labels=").append(URLEncoder.encode(query.label(), StandardCharsets.UTF_8));
        }
        ForgeResponse response = http.get(url.toString(), headers(apiCredential), query.maxBytes());
        if (response.status() == 410) {
            return new IssuePage(List.of(), false);
        }
        List<ForgeIssue> issues = ForgeIssues.page(http.require(response), ForgeIssues.GITHUB, URI.create(base).getHost());
        String link = response.header("link");
        return new IssuePage(issues, link != null && link.contains("rel=\"next\""));
    }

    @Override
    public Optional<ForgeIssue> issue(String baseUrl, String apiCredential, String fullPath, long number,
                                      int maxBytes) {
        String base = http.normalizeBaseUrl(baseUrl);
        ForgeResponse response = http.get(apiUrl(base) + "/repos/" + PayloadSupport.segments(fullPath) + "/issues/" + number,
                headers(apiCredential), maxBytes);
        // 410: issues turned off or the issue deleted; 301: transferred to another repository.
        if (response.status() == 404 || response.status() == 410 || response.status() == 301) {
            return Optional.empty();
        }
        return ForgeIssues.one(http.require(response), ForgeIssues.GITHUB, URI.create(base).getHost(), number);
    }

    private static String apiUrl(String baseUrl) {
        return baseUrl.equals("https://github.com") ? "https://api.github.com" : baseUrl + "/api/v3";
    }

    private static Map<String, String> headers(String apiCredential) {
        return apiCredential == null
                ? Map.of("X-GitHub-Api-Version", "2022-11-28")
                : Map.of("X-GitHub-Api-Version", "2022-11-28", "Authorization", "Bearer " + apiCredential);
    }

    private static Optional<ScmEvent> push(String deliveryId, String repository, JsonNode root) {
        String ref = text(root, "ref");
        boolean created = root.path("created").asBoolean(false);
        boolean deleted = root.path("deleted").asBoolean(false);
        String tag = PayloadSupport.tag(ref);
        if (tag != null) {
            return Optional.of(new TagEvent(deliveryId, repository, tag, !deleted,
                    deleted ? null : PayloadSupport.sha(text(root, "after")), tagUrl(root, tag)));
        }
        String branch = PayloadSupport.branch(ref);
        if (branch == null) {
            return Optional.empty();
        }
        String pusher = text(root.path("sender"), "login");
        String pusherId = text(root.path("sender"), "id");
        List<ScmCommit> commits = GitHubStylePayloads.commits(root, pusher, pusherId, true);
        String branchUrl = treeUrl(text(root.path("repository"), "html_url"), branch);
        return Optional.of(new PushEvent(deliveryId, repository, branch, text(root, "before"), text(root, "after"),
                created, deleted, branchUrl, commits,
                pusher == null ? null : new ScmPusher(pusher, GitHubStylePayloads.pusherEmail(root, pusher), pusherId)));
    }

    private static Optional<ScmEvent> created(String deliveryId, String repository, JsonNode root, boolean created) {
        String name = text(root, "ref");
        String kind = text(root, "ref_type");
        if (name == null || kind == null) {
            return Optional.empty();
        }
        if (kind.equals("tag")) {
            return Optional.of(new TagEvent(deliveryId, repository, name, created, null, tagUrl(root, name)));
        }
        if (!kind.equals("branch")) {
            return Optional.empty();
        }
        String url = treeUrl(text(root.path("repository"), "html_url"), name);
        JsonNode sender = root.path("sender");
        String login = text(sender, "login");
        return Optional.of(new BranchEvent(deliveryId, repository, name, created, url,
                login == null ? null : new ScmPusher(login, null, text(sender, "id"))));
    }

    // The checks of one GitHub App (Actions or another CI) on a commit.
    private static Optional<ScmEvent> checkSuite(String deliveryId, String repository, JsonNode root) {
        JsonNode suite = root.path("check_suite");
        String sha = PayloadSupport.sha(text(suite, "head_sha"));
        JsonNode app = suite.path("app");
        String name = text(app, "slug") != null ? text(app, "slug") : text(app, "name");
        CiStatus status = switch (String.valueOf(text(suite, "status"))) {
            case "requested", "queued", "waiting", "pending" -> CiStatus.PENDING;
            case "in_progress" -> CiStatus.RUNNING;
            case "completed" -> conclusion(text(suite, "conclusion"));
            default -> null;
        };
        if (sha == null || name == null || status == null) {
            return Optional.empty();
        }
        return Optional.of(new CiEvent(deliveryId, repository, sha, PayloadSupport.source("check", name), null,
                status, PayloadSupport.join(text(root.path("repository"), "html_url"), "/commit/" + sha + "/checks"),
                PayloadSupport.instant(text(suite, "updated_at"))));
    }

    // "stale" (GitHub gave up waiting) and unknown conclusions say nothing about the commit.
    private static CiStatus conclusion(String conclusion) {
        return switch (String.valueOf(conclusion)) {
            case "success", "neutral", "skipped" -> CiStatus.SUCCESS;
            case "failure", "timed_out", "action_required", "startup_failure" -> CiStatus.FAILED;
            case "cancelled" -> CiStatus.CANCELLED;
            default -> null;
        };
    }
}
