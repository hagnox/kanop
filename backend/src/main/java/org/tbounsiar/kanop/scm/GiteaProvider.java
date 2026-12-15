// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.tbounsiar.kanop.scm.PayloadSupport.text;

import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.util.UriUtils;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.CiStatus;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.scm.ForgeHttp.ForgeResponse;
import org.tbounsiar.kanop.scm.ScmEvent.BranchEvent;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;
import org.tbounsiar.kanop.scm.ScmEvent.PushEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ScmPusher;
import org.tbounsiar.kanop.scm.ScmEvent.TagEvent;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Self-hosted Gitea and Forgejo (a fork of Gitea with the same API), one bean per {@link Flavor}. API
 * {base}/api/v1 with a user's access token; webhooks of type Gitea or Forgejo use GitHub's format: signature
 * X-Hub-Signature-256, push, create, delete and pull_request payloads. The flavours differ only by their event
 * header and by how CI results arrive: Gitea sends commit statuses ("status"), Forgejo sends no commit status
 * event, only its own Actions runs ("workflow_run_*").
 */
public class GiteaProvider implements ScmProvider {

    private static final String WORKFLOW_RUN = "workflow_run_";
    // The largest page of the forge API (Gitea's MAX_RESPONSE_ITEMS default).
    private static final int STATUS_PAGE = 50;

    public enum Flavor {
        GITEA(ScmType.GITEA, "X-Gitea-Event"),
        // Forgejo also sends the X-Gitea-* headers, with the same values.
        FORGEJO(ScmType.FORGEJO, "X-Forgejo-Event");

        private final ScmType type;
        private final String eventHeader;

        Flavor(ScmType type, String eventHeader) {
            this.type = type;
            this.eventHeader = eventHeader;
        }
    }

    private final Flavor flavor;
    private final ForgeHttp http;
    private final JsonMapper jsonMapper;

    public GiteaProvider(Flavor flavor, ForgeHttp http, JsonMapper jsonMapper) {
        this.flavor = flavor;
        this.http = http;
        this.jsonMapper = jsonMapper;
    }

    @Override
    public ScmType type() {
        return flavor.type;
    }

    /** None: these forges are self-hosted, so a connection names its server. */
    @Override
    public String defaultBaseUrl() {
        return null;
    }

    @Override
    public boolean syncsIssues() {
        return true;
    }

    @Override
    public Optional<ScmEvent> parseWebhook(WebhookRequest request, String webhookSecret) {
        GitHubStylePayloads.verifySignature(request, webhookSecret);
        // The X-*-Delivery headers are outside the signature: the signed body is the key, as for GitHub.
        String deliveryId = request.bodyDeliveryId();
        String event = request.header(flavor.eventHeader);
        if (event == null) {
            return Optional.empty();
        }
        JsonNode root = PayloadSupport.parse(jsonMapper, request.body());
        String repository = text(root.path("repository"), "full_name");
        if (repository == null && event.startsWith(WORKFLOW_RUN)) {
            repository = text(root.path("run").path("repository"), "full_name");
        }
        if (repository == null) {
            return Optional.empty();
        }
        if (event.startsWith(WORKFLOW_RUN)) {
            return workflowRun(deliveryId, repository, root);
        }
        return switch (event) {
            case "push" -> push(deliveryId, repository, root);
            case "create", "delete" -> created(deliveryId, repository, root, event.equals("create"));
            case "pull_request" -> Optional.of(GitHubStylePayloads.review(deliveryId, repository, root));
            // The status id orders the webhook and the poll (commitStatuses) results of one context alike.
            case "status" -> GitHubStylePayloads.commitStatus(deliveryId, repository,
                    PayloadSupport.sha(text(root, "sha")), root, text(root, "state"), statusId(root));
            case "issues" -> GitHubStylePayloads.issue(deliveryId, repository, root);
            default -> Optional.empty();
        };
    }

    @Override
    public RepoInfo repository(String baseUrl, String apiCredential, String fullPath) {
        JsonNode repo = http.getJson(repoUrl(baseUrl, fullPath), headers(apiCredential));
        return new RepoInfo(text(repo, "id"), text(repo, "full_name"), text(repo, "default_branch"),
                PayloadSupport.url(text(repo, "html_url")));
    }

    @Override
    public Optional<ForgeAccount> account(String baseUrl, String apiCredential, String login) {
        ForgeResponse response = http.exchange(HttpMethod.GET, apiUrl(baseUrl) + "/users/"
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
        ForgeResponse created = http.exchange(HttpMethod.POST, repoUrl(baseUrl, fullPath) + "/branches",
                headers(apiCredential), Map.of("new_branch_name", name, "old_branch_name", from));
        // 409: a branch of that name exists; a missing base or repository is 404.
        if (created.status() == 409) {
            return false;
        }
        http.require(created);
        return true;
    }

    @Override
    public String branchUrl(String webUrl, String name) {
        return PayloadSupport.join(webUrl, "/src/branch/" + PayloadSupport.segments(name));
    }

    @Override
    public boolean listsChangedFiles() {
        return true;
    }

    // 50 is the default cap of a page on Gitea and Forgejo (MAX_RESPONSE_ITEMS).
    @Override
    public List<String> changedFiles(String baseUrl, String apiCredential, String fullPath, long reviewNumber,
                                     int maxFiles) {
        String files = repoUrl(baseUrl, fullPath) + "/pulls/" + reviewNumber + "/files?limit=50&page=";
        return ChangedFiles.collect(50, maxFiles, page -> http.require(http.get(files + page, headers(apiCredential),
                ChangedFiles.MAX_PAGE_BYTES)), "filename", "previous_filename");
    }

    @Override
    public void comment(String baseUrl, String apiCredential, String fullPath, long reviewNumber, String markdown) {
        http.postJson(repoUrl(baseUrl, fullPath) + "/issues/" + reviewNumber + "/comments", headers(apiCredential),
                Map.of("body", markdown));
    }

    @Override
    public void setIssueState(String baseUrl, String apiCredential, String fullPath, long number, boolean open) {
        http.require(http.exchange(HttpMethod.PATCH, repoUrl(baseUrl, fullPath) + "/issues/" + number,
                headers(apiCredential), Map.of("state", open ? "open" : "closed")));
    }

    // type=issues leaves pull requests out on the forge; ForgeIssues drops any that still come (pull_request set).
    @Override
    public IssuePage issues(String baseUrl, String apiCredential, String fullPath, IssueQuery query) {
        StringBuilder url = new StringBuilder(repoUrl(baseUrl, fullPath)).append("/issues?type=issues&state=")
                .append(query.state().name().toLowerCase(Locale.ROOT)).append("&sort=latest&limit=")
                .append(query.perPage()).append("&page=").append(query.page());
        if (query.label() != null) {
            url.append("&labels=").append(URLEncoder.encode(query.label(), StandardCharsets.UTF_8));
        }
        ForgeResponse response = http.get(url.toString(), headers(apiCredential), query.maxBytes());
        List<ForgeIssue> issues = ForgeIssues.page(http.require(response), ForgeIssues.GITEA, webHost(baseUrl));
        if (query.label() != null) {
            // A label name the repository does not have (an organization label, a name with a comma) is ignored
            // by the forge, which then lists every issue (checked on Forgejo 17.0.2).
            issues = issues.stream().filter(issue -> issue.labels().stream()
                    .anyMatch(label -> label.equalsIgnoreCase(query.label()))).toList();
        }
        String link = response.header("link");
        return new IssuePage(issues, link != null && link.contains("rel=\"next\""));
    }

    @Override
    public Optional<ForgeIssue> issue(String baseUrl, String apiCredential, String fullPath, long number,
                                      int maxBytes) {
        ForgeResponse response = http.get(repoUrl(baseUrl, fullPath) + "/issues/" + number, headers(apiCredential),
                maxBytes);
        if (response.status() == 404) {
            return Optional.empty();
        }
        return ForgeIssues.one(http.require(response), ForgeIssues.GITEA, webHost(baseUrl), number);
    }

    /** Forgejo sends no webhook for a status posted through its API (Gitea does, but polling costs little). */
    @Override
    public boolean pollsCommitStatuses() {
        return true;
    }

    // The combined status lists the latest status of each context; "status" is the state in this answer.
    @Override
    public CommitStatuses commitStatuses(String baseUrl, String apiCredential, String fullPath, String sha) {
        if (PayloadSupport.sha(sha) == null) {
            throw new IllegalArgumentException("Not a commit id");
        }
        JsonNode combined = http.getJson(repoUrl(baseUrl, fullPath) + "/commits/"
                + UriUtils.encodePathSegment(sha, StandardCharsets.UTF_8) + "/status?limit=" + STATUS_PAGE,
                headers(apiCredential));
        List<CiEvent> statuses = new ArrayList<>();
        boolean pending = false;
        int listed = 0;
        for (JsonNode status : combined.path("statuses").values()) {
            // A forge ignoring the limit is read no further; the commit then never counts as finished.
            if (++listed > STATUS_PAGE) {
                break;
            }
            String state = text(status, "status");
            pending |= "pending".equals(state);
            GitHubStylePayloads.commitStatus(null, fullPath, sha, status, state, statusId(status))
                    .ifPresent(event -> statuses.add((CiEvent) event));
        }
        boolean complete = listed > 0 && combined.path("total_count").asLong(0) <= listed;
        return new CommitStatuses(statuses, complete && !pending && statuses.size() == listed);
    }

    private static Long statusId(JsonNode status) {
        long id = status.path("id").asLong(0);
        return id > 0 ? id : null;
    }

    private String webHost(String baseUrl) {
        return URI.create(http.normalizeBaseUrl(baseUrl)).getHost();
    }

    private String apiUrl(String baseUrl) {
        return http.normalizeBaseUrl(baseUrl) + "/api/v1";
    }

    private String repoUrl(String baseUrl, String fullPath) {
        String[] parts = fullPath.split("/");
        if (parts.length != 2 || parts[0].isEmpty() || parts[1].isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "A Gitea or Forgejo repository path is owner/name");
        }
        return apiUrl(baseUrl) + "/repos/" + Arrays.stream(parts)
                .map(part -> UriUtils.encodePathSegment(part, StandardCharsets.UTF_8)).collect(Collectors.joining("/"));
    }

    private static Map<String, String> headers(String apiCredential) {
        return apiCredential == null ? Map.of() : Map.of("Authorization", "token " + apiCredential);
    }

    private static String htmlUrl(JsonNode root) {
        return text(root.path("repository"), "html_url");
    }

    private static String tagUrl(JsonNode root, String name) {
        return PayloadSupport.join(htmlUrl(root), "/releases/tag/" + PayloadSupport.segments(name));
    }

    // No "created"/"deleted" fields as on GitHub: a zero before or after sha says it.
    private Optional<ScmEvent> push(String deliveryId, String repository, JsonNode root) {
        String ref = text(root, "ref");
        String before = text(root, "before");
        String after = text(root, "after");
        boolean deleted = PayloadSupport.zeroSha(after);
        String tag = PayloadSupport.tag(ref);
        if (tag != null) {
            return Optional.of(new TagEvent(deliveryId, repository, tag, !deleted,
                    deleted ? null : PayloadSupport.sha(after), tagUrl(root, tag)));
        }
        String branch = PayloadSupport.branch(ref);
        if (branch == null) {
            return Optional.empty();
        }
        String pusher = text(root.path("sender"), "login");
        String pusherId = text(root.path("sender"), "id");
        return Optional.of(new PushEvent(deliveryId, repository, branch, before, after,
                PayloadSupport.zeroSha(before), deleted, branchUrl(htmlUrl(root), branch),
                GitHubStylePayloads.commits(root, pusher, pusherId, false),
                pusher == null ? null : new ScmPusher(pusher, null, pusherId)));
    }

    // Unlike GitHub, the create and delete payloads give the full ref (refs/heads/..., refs/tags/...).
    private Optional<ScmEvent> created(String deliveryId, String repository, JsonNode root, boolean created) {
        String ref = text(root, "ref");
        String kind = text(root, "ref_type");
        if (ref == null || kind == null) {
            return Optional.empty();
        }
        if (kind.equals("tag")) {
            String tag = PayloadSupport.tag(ref);
            String name = tag != null ? tag : ref;
            return Optional.of(new TagEvent(deliveryId, repository, name, created,
                    created ? PayloadSupport.sha(text(root, "sha")) : null, tagUrl(root, name)));
        }
        if (!kind.equals("branch")) {
            return Optional.empty();
        }
        String branch = PayloadSupport.branch(ref);
        String name = branch != null ? branch : ref;
        JsonNode sender = root.path("sender");
        String login = text(sender, "login");
        return Optional.of(new BranchEvent(deliveryId, repository, name, created, branchUrl(htmlUrl(root), name),
                login == null ? null : new ScmPusher(login, null, text(sender, "id"))));
    }

    // A Forgejo Actions run: one source per workflow file, a later run (higher id) replaces an earlier one.
    private static Optional<ScmEvent> workflowRun(String deliveryId, String repository, JsonNode root) {
        JsonNode run = root.path("run");
        String sha = PayloadSupport.sha(text(run, "commit_sha"));
        String workflow = text(run, "workflow_id");
        long id = run.path("id").asLong(0);
        CiStatus status = switch (String.valueOf(text(run, "status"))) {
            case "waiting", "blocked" -> CiStatus.PENDING;
            case "running" -> CiStatus.RUNNING;
            case "success" -> CiStatus.SUCCESS;
            case "failure" -> CiStatus.FAILED;
            case "cancelled", "skipped" -> CiStatus.CANCELLED;
            default -> null;
        };
        if (sha == null || workflow == null || id <= 0 || status == null) {
            return Optional.empty();
        }
        String url = PayloadSupport.url(text(run, "html_url"));
        return Optional.of(new CiEvent(deliveryId, repository, sha, PayloadSupport.source("workflow", workflow), id,
                status, url != null ? url
                        : PayloadSupport.join(text(run.path("repository"), "html_url"), "/actions/runs/" + id),
                PayloadSupport.instant(text(run, "updated"))));
    }
}
