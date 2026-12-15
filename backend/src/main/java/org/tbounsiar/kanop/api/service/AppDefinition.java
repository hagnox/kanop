// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

/**
 * An app of the catalogue: a feature a project switches on. Each app is a Spring bean; {@link AppCatalogue} collects them. The UI shows the
 * translations {@code apps.<id>.name} and {@code apps.<id>.description}; {@link #name()} and
 * {@link #description()} are the English texts for API and MCP clients.
 */
public interface AppDefinition {

    /** Stable id stored in project_app and used by the API, lowercase words joined by hyphens. */
    String id();

    String name();

    String description();

    /** Page of the documentation site below the language folder, e.g. {@code user-guide/apps/#my-app}. */
    String docsPath();

    /**
     * Called in the enabling transaction, each time the app goes from off to on. The app's own set-up only:
     * data left by an earlier activation is still there and must be kept.
     */
    default void onEnable(Long projectId) {
    }

    /** Called in the disabling transaction. The app stops acting; its data and settings stay. */
    default void onDisable(Long projectId) {
    }
}
