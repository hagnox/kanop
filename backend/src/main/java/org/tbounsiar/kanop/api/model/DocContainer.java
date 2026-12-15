// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/**
 * What holds a page tree: a project or a documentation space, exactly one of the two ids set. The page services
 * work on a container, so the project and space endpoints share them and differ only in their access rules.
 */
public record DocContainer(Long projectId, Long spaceId) {

    public DocContainer {
        if ((projectId == null) == (spaceId == null)) {
            throw new IllegalArgumentException("A container is a project or a space");
        }
    }

    public static DocContainer project(Long projectId) {
        return new DocContainer(projectId, null);
    }

    public static DocContainer space(Long spaceId) {
        return new DocContainer(null, spaceId);
    }

    public boolean isSpace() {
        return spaceId != null;
    }
}
