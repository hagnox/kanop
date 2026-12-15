// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;

/** A page of the tree without its body. */
public record DocPageNode(Long id, int uid, Long parentId, int rank, String title, Instant updatedAt,
                          Long updatedById) {
}
