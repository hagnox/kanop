// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import java.util.Set;
import org.tbounsiar.kanop.api.model.ProjectRole;

/** The reader an event item is rendered for, with the same merged roles as the security bean. */
public interface Viewer {

    Long userId();

    boolean admin();

    Set<ProjectRole> roles(Long projectId);

    boolean owner(Long projectId);

    /** Manages the documentation space (the role, not the administrator flag). */
    default boolean managesSpace(Long spaceId) {
        return false;
    }

    default boolean member(Long projectId) {
        return owner(projectId) || !roles(projectId).isEmpty();
    }

    default boolean canRead(Long projectId, boolean privateProject) {
        return admin() || member(projectId) || !privateProject;
    }
}
