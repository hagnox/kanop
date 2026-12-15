// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.DocContainer;

/**
 * Page rights of a container, for the services shared by project and space pages: the project rules
 * ({@code @security}) for a project, the space rules ({@code @docSpaceSecurity}) for a space.
 */
@Component("docAccess")
@RequiredArgsConstructor
public class DocAccess {

    private final ProjectSecurity projects;
    private final DocSpaceSecurity spaces;

    /** Reads the container, or 404 (project or space not found). */
    public boolean visible(DocContainer container) {
        return container.isSpace() ? spaces.visible(container.spaceId()) : projects.visible(container.projectId());
    }

    public boolean writable(DocContainer container) {
        return container.isSpace() ? spaces.writable(container.spaceId())
                : projects.projectWritable(container.projectId());
    }
}
