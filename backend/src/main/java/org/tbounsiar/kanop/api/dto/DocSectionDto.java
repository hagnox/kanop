// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** A section of a page: {@code text} is the exact part of the body, to send back as the original of a fragment. */
public record DocSectionDto(String heading, int level, String anchor, String text) {
}
