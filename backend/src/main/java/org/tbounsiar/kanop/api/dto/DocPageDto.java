// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import java.util.List;

/** version: the current version number, to send back as baseVersion when saving. */
public record DocPageDto(Long id, int uid, String reference, Long parentId, int rank, String title, String body,
                         int version, Instant createdAt, UserSummaryDto createdBy, Instant updatedAt,
                         UserSummaryDto updatedBy, List<DocReferenceDto> references) {
}
