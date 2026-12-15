// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** The body of version from compared line by line with the body of version to. */
public record DocPageDiffDto(int from, int to, boolean titleChanged, List<DocDiffLineDto> lines) {
}
