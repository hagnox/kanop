// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

public record SearchResultsDto(SearchGroupDto stories, SearchGroupDto tasks, SearchGroupDto features,
                               SearchGroupDto pages) {
}
