// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.tbounsiar.kanop.scm.PayloadSupport.text;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriUtils;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.CiStatus;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.scm.ForgeHttp.ForgeResponse;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;
import org.tbounsiar.kanop.scm.ScmEvent.PushEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewEvent;
import org.tbounsiar.kanop.scm.ScmEvent.ReviewState;
import org.tbounsiar.kanop.scm.ScmEvent.ScmCommit;
import org.tbounsiar.kanop.scm.ScmEvent.ScmPusher;
import org.tbounsiar.kanop.scm.ScmEvent.TagEvent;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Bitbucket Cloud: API 2.0 at api.bitbucket.org with a repository access token (Bearer) or an Atlassian API token
 * given as email:token (Basic). Webhooks are signed like GitHub's but under X-Hub-Signature, the event is in
 * X-Event-Key, and one repo:push lists every ref it changed: each ref gives its own event.
 */
@Component
public class BitbucketProvider implements ScmProvider {

    private static final String BASE_URL = "https://bitbucket.org";
    private static final String API_URL = "https://api.bitbucket.org/2.0";
    private static final String ZERO_SHA = "0".repeat(40);
    // A commit author as Bitbucket sends it, "Name <email>".
    private static final Pattern RAW_AUTHOR = Pattern.compile("^(.*?)\\s*<([^<>]*)>\\s*$");

    private final ForgeHttp http;
    private final JsonMapper jsonMapper;

    public BitbucketProvider(ForgeHttp http, JsonMapper jsonMapper) {
        this.http = http;
        this.jsonMapper = jsonMapper;
    }

    @Override
    public ScmType type() {
        return ScmType.BITBUCKET_CLOUD;
    }

    @Override
    public String defaultBaseUrl() {
        return BASE_URL;
    }

    @Override
    public Optional<ScmEvent> parseWebhook(WebhookRequest request, String webhookSecret) {
        return parseWebhookEvents(request, webhookSecret).stream().findFirst();
    }

    @Override
    public List<ScmEvent> parseWebhookEvents(WebhookRequest request, String webhookSecret) {
        GitHubStylePayloads.verifySignature(request, webhookSecret, "X-Hub-Signature");
        // X-Request-UUID is outside the signature: the signed body is the key, as for GitHub.
        String deliveryId = request.bodyDeliveryId();
        String event = request.header("X-Event-Key");
        if (event == null) {
            return List.of();
        }
        JsonNode root = PayloadSupport.parse(jsonMapper, request.body());
        String repository = text(root.path("repository"), "full_name");
        if (repository == null) {
            return List.of();
        }
        return switch (event) {
            case "repo:push" -> push(deliveryId, repository, root);
            case "pullrequest:created", "pullrequest:updated", "pullrequest:fulfilled", "pullrequest:rejected" ->
                    review(deliveryId, repository, root, event.substring("pullrequest:".length()));
            case "repo:commit_status_created", "repo:commit_status_updated" ->
                    commitStatus(deliveryId, repository, root.path("commit_status")).stream().toList();
            default -> List.of();
        };
    }

    @Override
    public RepoInfo repository(String baseUrl, String apiCredential, String fullPath) {
        JsonNode repo = http.getJson(repoUrl(baseUrl, fullPath), headers(apiCredential));
        return new RepoInfo(text(repo, "uuid"), text(repo, "full_name"), text(repo.path("mainbranch"), "name"),
                PayloadSupport.url(text(repo.path("links").path("html"), "href")));
    }

    // Bitbucket finds no account by its nickname (privacy): the login given is the Atlassian account id.
    @Override
    public Optional<ForgeAccount> account(String baseUrl, String apiCredential, String login) {
        ForgeResponse response = http.exchange(HttpMethod.GET, apiUrl(baseUrl) + "/users/"
                + UriUtils.encodePathSegment(login, StandardCharsets.UTF_8), headers(apiCredential), null);
        if (response.status() == 404) {
            return Optional.empty();
        }
        JsonNode user = http.require(response);
        String id = text(user, "account_id");
        String name = text(user, "nickname");
        return id == null ? Optional.empty() : Optional.of(new ForgeAccount(id, name != null ? name : id));
    }

    @Override
    public boolean createBranch(String baseUrl, String apiCredential, String fullPath, String name, String from) {
        String branches = repoUrl(baseUrl, fullPath) + "/refs/branches";
        // Bitbucket answers 404 to an encoded slash in a branch name: each part is encoded, the slashes kept.
        ForgeResponse base = http.exchange(HttpMethod.GET, branches + "/" + PayloadSupport.segments(from),
                headers(apiCredential), null);
        String sha = PayloadSupport.sha(text(http.require(base).path("target"), "hash"));
        if (sha == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_GATEWAY, Code.SCM_FORGE_UNAVAILABLE,
                    "The forge gave no commit for the branch " + from);
        }
        ForgeResponse created = http.exchange(HttpMethod.POST, branches, headers(apiCredential),
                Map.of("name", name, "target", Map.of("hash", sha)));
        // An existing name is a 400 among other refusals: the branch is looked up to tell them apart.
        if (created.status() == 400 && http.exchange(HttpMethod.GET, branches + "/" + PayloadSupport.segments(name),
                headers(apiCredential), null).ok()) {
            return false;
        }
        http.require(created);
        return true;
    }

    @Override
    public String branchUrl(String webUrl, String name) {
        return PayloadSupport.join(webUrl, "/branch/" + PayloadSupport.segments(name));
    }

    @Override
    public void comment(String baseUrl, String apiCredential, String fullPath, long reviewNumber, String markdown) {
        http.postJson(repoUrl(baseUrl, fullPath) + "/pullrequests/" + reviewNumber + "/comments",
                headers(apiCredential), Map.of("content", Map.of("raw", markdown)));
    }

    private List<ScmEvent> push(String deliveryId, String repository, JsonNode root) {
        JsonNode actor = root.path("actor");
        String pusherId = text(actor, "account_id");
        String pusherName = text(actor, "nickname") != null ? text(actor, "nickname") : text(actor, "display_name");
        ScmPusher pusher = pusherName == null ? null : new ScmPusher(pusherName, null, pusherId);
        String webUrl = text(root.path("repository").path("links").path("html"), "href");
        List<JsonNode> changes = root.path("push").path("changes").values().stream().toList();
        List<ScmEvent> events = new ArrayList<>();
        for (int i = 0; i < changes.size(); i++) {
            String id = changes.size() == 1 ? deliveryId : deliveryId + "#" + i;
            change(id, repository, webUrl, changes.get(i), pusher).ifPresent(events::add);
        }
        return events;
    }

    private Optional<ScmEvent> change(String deliveryId, String repository, String webUrl, JsonNode change,
                                      ScmPusher pusher) {
        JsonNode next = change.path("new");
        JsonNode previous = change.path("old");
        boolean deleted = next.isNull() || next.isMissingNode();
        JsonNode ref = deleted ? previous : next;
        String type = text(ref, "type");
        String name = text(ref, "name");
        if (type == null || name == null) {
            return Optional.empty();
        }
        String html = PayloadSupport.url(text(ref.path("links").path("html"), "href"));
        if (type.equals("tag") || type.equals("annotated_tag")) {
            return Optional.of(new TagEvent(deliveryId, repository, name, !deleted,
                    deleted ? null : PayloadSupport.sha(text(next.path("target"), "hash")),
                    html != null ? html : PayloadSupport.join(webUrl, "/src/" + PayloadSupport.segments(name))));
        }
        if (!type.equals("branch")) {
            return Optional.empty();
        }
        boolean created = previous.isNull() || previous.isMissingNode();
        String before = created ? ZERO_SHA : text(previous.path("target"), "hash");
        String after = deleted ? ZERO_SHA : text(next.path("target"), "hash");
        return Optional.of(new PushEvent(deliveryId, repository, name, before, after, created, deleted,
                branchUrl(webUrl, name), deleted ? List.of() : commits(change, pusher), pusher));
    }

    // Bitbucket ties an author address to an account only by its own matching: like Gitea, only the
    // authenticated pusher's own commits carry the account, and no address counts as verified.
    private static List<ScmCommit> commits(JsonNode change, ScmPusher pusher) {
        List<ScmCommit> commits = new ArrayList<>();
        for (JsonNode commit : change.path("commits").values()) {
            if (commits.size() == PayloadSupport.MAX_COMMITS) {
                break;
            }
            String sha = PayloadSupport.sha(text(commit, "hash"));
            if (sha == null) {
                continue;
            }
            JsonNode author = commit.path("author");
            String accountId = text(author.path("user"), "account_id");
            boolean own = pusher != null && accountId != null && accountId.equals(pusher.accountId());
            String[] raw = rawAuthor(text(author, "raw"));
            String name = raw[0] != null ? raw[0] : text(author.path("user"), "display_name");
            commits.add(new ScmCommit(sha, PayloadSupport.message(commit, "message"), name, raw[1], false,
                    PayloadSupport.url(text(commit.path("links").path("html"), "href")),
                    PayloadSupport.instant(text(commit, "date")), own ? accountId : null));
        }
        return commits;
    }

    private static String[] rawAuthor(String raw) {
        if (raw == null) {
            return new String[] {null, null};
        }
        Matcher matcher = RAW_AUTHOR.matcher(raw);
        if (!matcher.matches()) {
            return new String[] {raw.strip(), null};
        }
        String name = matcher.group(1).strip();
        String email = matcher.group(2).strip();
        return new String[] {name.isEmpty() ? null : name, email.isEmpty() ? null : email};
    }

    private static List<ScmEvent> review(String deliveryId, String repository, JsonNode root, String action) {
        JsonNode pull = root.path("pullrequest");
        long number = pull.path("id").asLong(0);
        if (number <= 0) {
            return List.of();
        }
        ReviewState state = switch (String.valueOf(text(pull, "state"))) {
            case "MERGED" -> ReviewState.MERGED;
            case "DECLINED", "SUPERSEDED" -> ReviewState.CLOSED;
            default -> ReviewState.OPEN;
        };
        JsonNode author = pull.path("author");
        String authorName = text(author, "nickname") != null ? text(author, "nickname")
                : text(author, "display_name");
        return List.of(new ReviewEvent(deliveryId, repository, number, PayloadSupport.message(pull, "title"),
                text(pull.path("source").path("branch"), "name"), text(pull.path("destination").path("branch"), "name"),
                state, action, PayloadSupport.url(text(pull.path("links").path("html"), "href")), authorName, null,
                false, PayloadSupport.instant(text(pull, "updated_on")), text(author, "account_id"),
                PayloadSupport.sha(text(pull.path("source").path("commit"), "hash"))));
    }

    // The status names its commit only through its API link, .../commit/<hash>.
    private static Optional<ScmEvent> commitStatus(String deliveryId, String repository, JsonNode status) {
        String key = text(status, "key");
        String link = text(status.path("links").path("commit"), "href");
        String sha = PayloadSupport.sha(text(status.path("commit"), "hash"));
        if (sha == null && link != null) {
            sha = PayloadSupport.sha(link.substring(link.lastIndexOf('/') + 1));
        }
        CiStatus ci = switch (String.valueOf(text(status, "state"))) {
            case "INPROGRESS" -> CiStatus.RUNNING;
            case "SUCCESSFUL" -> CiStatus.SUCCESS;
            case "FAILED" -> CiStatus.FAILED;
            case "STOPPED" -> CiStatus.CANCELLED;
            default -> null;
        };
        if (sha == null || key == null || ci == null) {
            return Optional.empty();
        }
        return Optional.of(new CiEvent(deliveryId, repository, sha, PayloadSupport.source("status", key), null, ci,
                PayloadSupport.url(text(status, "url")), PayloadSupport.instant(text(status, "updated_on"))));
    }

    // Tests point a connection at a local stub; the real forge has its API on another host.
    private String apiUrl(String baseUrl) {
        String base = http.normalizeBaseUrl(baseUrl);
        return base.equals(BASE_URL) ? API_URL : base + "/2.0";
    }

    private String repoUrl(String baseUrl, String fullPath) {
        String[] parts = fullPath.split("/", -1);
        if (parts.length != 2 || Arrays.stream(parts).anyMatch(part -> part.isEmpty() || part.startsWith("."))) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "A Bitbucket Cloud repository path is workspace/repository");
        }
        return apiUrl(baseUrl) + "/repositories/" + Arrays.stream(parts).map(BitbucketProvider::encoded)
                .collect(Collectors.joining("/"));
    }

    private static String encoded(String segment) {
        return UriUtils.encodePathSegment(segment, StandardCharsets.UTF_8);
    }

    // An Atlassian API token goes with the account's email (Basic); an access token alone is a Bearer.
    private static Map<String, String> headers(String apiCredential) {
        if (apiCredential == null) {
            return Map.of();
        }
        if (apiCredential.contains(":")) {
            return Map.of("Authorization", "Basic "
                    + Base64.getEncoder().encodeToString(apiCredential.getBytes(StandardCharsets.UTF_8)));
        }
        return Map.of("Authorization", "Bearer " + apiCredential);
    }
}
