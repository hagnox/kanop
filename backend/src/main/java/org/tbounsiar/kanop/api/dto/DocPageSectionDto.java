// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** One section of a page with the page version it was read from, the baseVersion of a fragment replacement. */
public record DocPageSectionDto(Long pageId, int version, String heading, int level, String anchor, String text) {
}
