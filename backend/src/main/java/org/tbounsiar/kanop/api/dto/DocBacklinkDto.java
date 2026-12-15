// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/**
 * A page citing a story, task or feature, possibly in another project than the item or in a documentation space
 * (then spaceId and spaceKey are set, projectId and projectKey null).
 */
public record DocBacklinkDto(Long id, int uid, String reference, Long parentId, int rank, String title,
                             Instant updatedAt, UserSummaryDto updatedBy, Long projectId, String projectKey,
                             Long spaceId, String spaceKey) {
}
