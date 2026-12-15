// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;

/**
 * Retrospective boards of the sprints ({@link RetrospectiveService}). No hook: the boards stay stored while the
 * app is off and come back as they were. The sprint's own retrospective text works without the app.
 */
@Component
public class RetrospectiveApp implements AppDefinition {

    public static final String ID = "retrospective";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "Retrospective board";
    }

    @Override
    public String description() {
        return "A board per sprint for the retrospective: anonymous cards in columns (keep / improve / ideas or"
                + " start / stop / continue), three votes per member, live updates, cards turned into tasks of the"
                + " next sprint or sandbox stories, and a summary written into the sprint retrospective.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }
}
