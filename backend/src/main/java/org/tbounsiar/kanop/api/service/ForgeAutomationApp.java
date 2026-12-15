// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;

/**
 * The automatic transitions from forge events (rules of {@link ScmSettingsService}, moves of
 * {@link AutomaticTransitions}). Traceability, CI status and release tags stay free. No hook: the rules stay
 * stored while the app is off and apply again as they were.
 */
@Component
public class ForgeAutomationApp implements AppDefinition {

    public static final String ID = "forge-automation";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "Forge automation";
    }

    @Override
    public String description() {
        return "Moves stories and tasks from forge events: a new branch starts its story (Kanban), a merged"
                + " review or a closing keyword in a commit closes tasks and stories. Rules are chosen in"
                + " Project settings > Repositories.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }
}
