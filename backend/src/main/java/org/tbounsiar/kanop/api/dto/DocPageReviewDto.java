// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/** A merged pull or merge request that touched the paths of a page, not yet marked reviewed. */
public record DocPageReviewDto(Long id, long number, String title, String url, Instant mergedAt, Instant flaggedAt) {
}
