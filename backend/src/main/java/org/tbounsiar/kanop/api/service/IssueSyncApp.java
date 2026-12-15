// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;

/**
 * Keeps the issues of linked repositories and their stories in step ({@link IssueSync}). Issue import stays
 * free. No hook: the repositories keep their switch while the app is off and sync again when it is back.
 */
@Component
public class IssueSyncApp implements AppDefinition {

    public static final String ID = "issue-sync";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "Issue sync";
    }

    @Override
    public String description() {
        return "Keeps forge issues and their stories in step: a new issue becomes a sandbox story, its title and"
                + " text follow the issue, and closing or reopening it completes or reopens the story; a story done"
                + " in Kanop closes its issue and reopening it reopens the issue. Turned on per repository in"
                + " Project settings > Repositories.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }
}
