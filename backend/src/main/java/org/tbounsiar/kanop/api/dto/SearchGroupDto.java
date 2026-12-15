// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;

/** The first items of one type; more is true when other items matched beyond the limit. */
public record SearchGroupDto(List<SearchHitDto> items, boolean more) {
}
