// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Component;

/**
 * Live planning poker ({@link PlanningPokerService}). Estimating a story alone works without it. No hook: the votes
 * stay stored while the app is off, hidden, and show again when it is enabled.
 */
@Component
public class PlanningPokerApp implements AppDefinition {

    public static final String ID = "planning-poker";

    @Override
    public String id() {
        return ID;
    }

    @Override
    public String name() {
        return "Planning poker";
    }

    @Override
    public String description() {
        return "The team estimates a story together: the Product Owner or Scrum Master opens a vote, the Scrum"
                + " Master and the developers each play a card of the project's scale, hidden from the others"
                + " until the reveal, then the agreed value becomes the story's estimate.";
    }

    @Override
    public String docsPath() {
        return "user-guide/apps/";
    }
}
