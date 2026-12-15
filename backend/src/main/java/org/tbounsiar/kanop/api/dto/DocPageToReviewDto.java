// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** A page of the project with merged changes to review, its pending reviews oldest first. */
public record DocPageToReviewDto(Long pageId, int uid, String reference, String title, Long repositoryId,
                                 String repositoryPath, String repositoryWebUrl, List<DocPageReviewDto> reviews) {
}
