// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** A version comparison for MCP clients: both titles and the body diff as unified diff text. */
public record DocPageTextDiffDto(int from, int to, String fromTitle, String toTitle, boolean titleChanged,
                                 String diff) {
}
