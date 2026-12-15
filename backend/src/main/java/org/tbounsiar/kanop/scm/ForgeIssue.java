// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.time.Instant;
import java.util.List;

/**
 * An issue as the forge gives it (pull and merge requests never are). Every text is the forge's,
 * untrusted: callers bound and escape it. body is null in listings; url is null unless it is an http(s)
 * address on the connection's host; authorId is the forge account id of the author.
 */
public record ForgeIssue(String externalId, long number, String title, String body, IssueState state,
                         List<String> labels, String authorName, String authorId, String url, Instant createdAt,
                         Instant updatedAt) {

    /** The same issue, its url kept only when it is an http(s) address on the given web host. */
    public ForgeIssue onHost(String webHost) {
        return new ForgeIssue(externalId, number, title, body, state, labels, authorName, authorId,
                ForgeIssues.webUrl(url, webHost), createdAt, updatedAt);
    }

    public enum IssueState {
        OPEN, CLOSED
    }
}
