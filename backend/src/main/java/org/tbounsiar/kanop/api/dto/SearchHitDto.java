// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import org.tbounsiar.kanop.api.model.ProjectType;

/**
 * One item found by the global search. reference: "KAN-12" for a story, "KAN-T12" for a task, "KAN-F4" for a
 * feature, "KAN-D4" for a documentation page. name is a page's title; state is null for a page. storyId, storyState
 * and sprintId are set for tasks only: the page that shows a task depends on them. excerpt: plain text of the
 * description (a page: the body) around the first query word it holds, null when it holds none. tags: the tag names
 * of a story, task or feature, sorted; empty for a page. A page of a documentation space has spaceId, spaceKey and
 * spaceName set, and the project fields null.
 */
public record SearchHitDto(
        SearchItemType type,
        Long id,
        int uid,
        String reference,
        String name,
        String state,
        String excerpt,
        Long projectId,
        String projectKey,
        String projectName,
        ProjectType projectType,
        Long storyId,
        String storyState,
        Long sprintId,
        List<String> tags,
        Long spaceId,
        String spaceKey,
        String spaceName) {
}
