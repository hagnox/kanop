// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;

/**
 * Pages linked to code ({@link DocCodeLinkService}, {@link DocCodeReviews}). No hook: while the app is off the links
 * and the reviews are kept and read, merged changes flag nothing and links cannot be set.
 */
@Component
public class DocCodeLinksApp implements AppDefinition {

    public static final String ID = "doc-code-links";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "Pages linked to code";
    }

    @Override
    public String description() {
        return "Link a documentation page to a repository of the project and to paths: when a pull or merge"
                + " request touching them is merged into the default branch, the page is flagged to review with a"
                + " link to the request. GitHub, GitLab, Gitea and Forgejo. Links stay readable while the app is off.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }
}
