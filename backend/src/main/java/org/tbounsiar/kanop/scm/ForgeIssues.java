// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import static org.tbounsiar.kanop.scm.PayloadSupport.text;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.function.Predicate;
import java.util.function.UnaryOperator;
import org.tbounsiar.kanop.scm.ForgeIssue.IssueState;
import tools.jackson.databind.JsonNode;

/** Reading the issues of a forge answer, shared by the providers; only the member names differ. */
final class ForgeIssues {

    /** Where a forge puts the number, the body, the author (object with login and id) and the web page. */
    record Fields(String number, String body, String author, String login, String url, Predicate<JsonNode> skip) {
    }

    static final Fields GITHUB = new Fields("number", "body", "user", "login", "html_url",
            // The issues API also lists pull requests: they carry a "pull_request" member.
            item -> item.hasNonNull("pull_request"));
    // Gitea and Forgejo issues have GitHub's shape, pull requests included when asked for.
    static final Fields GITEA = GITHUB;
    static final Fields GITLAB = new Fields("iid", "description", "author", "username", "web_url", item -> false);

    private ForgeIssues() {
    }

    /** The issues of a list answer, bodies left out (the listing never shows them). */
    static List<ForgeIssue> page(JsonNode items, Fields fields, String webHost) {
        List<ForgeIssue> issues = new ArrayList<>();
        if (items != null) {
            for (JsonNode item : items.values()) {
                issue(item, fields, url -> webUrl(url, webHost), false).ifPresent(issues::add);
            }
        }
        return issues;
    }

    static Optional<ForgeIssue> one(JsonNode item, Fields fields, String webHost, long number) {
        return item == null ? Optional.empty()
                : issue(item, fields, url -> webUrl(url, webHost), true).filter(found -> found.number() == number);
    }

    /** The issue of a webhook payload, body included and url unchecked: the event does not know the host. */
    static Optional<ForgeIssue> unchecked(JsonNode item, Fields fields) {
        return issue(item, fields, UnaryOperator.identity(), true);
    }

    private static Optional<ForgeIssue> issue(JsonNode item, Fields fields, UnaryOperator<String> url,
                                              boolean withBody) {
        if (fields.skip().test(item) || !item.path(fields.number()).isIntegralNumber()) {
            return Optional.empty();
        }
        List<String> labels = new ArrayList<>();
        for (JsonNode label : item.path("labels").values()) {
            String name = label.isString() ? label.stringValue() : text(label, "name");
            if (name != null) {
                labels.add(name);
            }
        }
        JsonNode author = item.path(fields.author());
        return Optional.of(new ForgeIssue(text(item, "id"), item.path(fields.number()).asLong(), text(item, "title"),
                withBody ? text(item, fields.body()) : null,
                "closed".equals(text(item, "state")) ? IssueState.CLOSED : IssueState.OPEN, labels,
                text(author, fields.login()), text(author, "id"), url.apply(text(item, fields.url())),
                PayloadSupport.instant(text(item, "created_at")), PayloadSupport.instant(text(item, "updated_at"))));
    }

    /**
     * The issue page only when it is a plain http(s) address on the forge's own web host: the link is shown
     * to members and put in story descriptions.
     */
    static String webUrl(String value, String webHost) {
        if (value == null || webHost == null || value.length() > 1000
                || value.chars().anyMatch(c -> Character.isWhitespace(c) || Character.isISOControl(c))) {
            return null;
        }
        try {
            URI uri = new URI(value);
            String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
            return (scheme.equals("https") || scheme.equals("http")) && uri.getRawUserInfo() == null
                    && webHost.equalsIgnoreCase(uri.getHost()) ? value : null;
        } catch (URISyntaxException exception) {
            return null;
        }
    }
}
