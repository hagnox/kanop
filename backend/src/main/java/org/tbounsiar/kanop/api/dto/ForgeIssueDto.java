// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.scm.ForgeIssue.IssueState;

/**
 * An issue of a linked repository, its texts as the forge gives them (untrusted, bounded). story is
 * the story it was already imported as in this project, null when not imported.
 */
public record ForgeIssueDto(long number, String title, IssueState state, List<String> labels, String authorName,
                            String url, Instant createdAt, Instant updatedAt, ImportedStoryDto story) {
}
