// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.model.ProjectType;

/**
 * An item cited by a page (KAN-12, KAN-T12, KAN-F3, KAN-D4) that the reader can read. state: the story or task
 * state, null for features and pages. projectType, and for tasks storyId, storyState and sprintId, tell which
 * screen shows the item, as for search results. A page of a documentation space has spaceId set and projectId
 * and projectType null.
 */
public record DocReferenceDto(String reference, DocReferenceType type, Long id, Long projectId, String name,
                              String state, ProjectType projectType, Long storyId, String storyState,
                              Long sprintId, Long spaceId) {

    public DocReferenceDto(String reference, DocReferenceType type, Long id, Long projectId, String name,
                           String state, ProjectType projectType, Long storyId, String storyState, Long sprintId) {
        this(reference, type, id, projectId, name, state, projectType, storyId, storyState, sprintId, null);
    }
}
