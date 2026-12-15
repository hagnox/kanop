// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;

/**
 * The repository and path patterns of a page; repositoryId is null and paths empty for a page without link.
 * toReview is true while reviews (oldest first) hold merged changes nobody marked reviewed.
 */
public record DocPageCodeLinkDto(Long pageId, Long repositoryId, String repositoryPath, String repositoryWebUrl,
                                 List<String> paths, boolean toReview, List<DocPageReviewDto> reviews,
                                 Instant updatedAt, UserSummaryDto updatedBy) {
}
