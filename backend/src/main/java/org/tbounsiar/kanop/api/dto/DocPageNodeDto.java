// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/** A page of the tree, without its body. */
public record DocPageNodeDto(Long id, int uid, String reference, Long parentId, int rank, String title,
                             Instant updatedAt, UserSummaryDto updatedBy) {
}
