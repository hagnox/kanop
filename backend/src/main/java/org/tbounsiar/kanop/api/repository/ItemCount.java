// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

/** A per-item count from a grouped query (attachments of stories, tasks, features, releases or sprints). */
public record ItemCount(Long itemId, Long count) {
}
