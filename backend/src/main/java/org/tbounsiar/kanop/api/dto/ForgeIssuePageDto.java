// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** One page of issues; hasMore says whether the forge has a next page (a page may be short or empty). */
public record ForgeIssuePageDto(List<ForgeIssueDto> items, int page, int perPage, boolean hasMore) {
}
