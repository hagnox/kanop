// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** RFC 7644 section 3.4.2: startIndex is 1-based. */
public record ScimListResponse<T>(List<String> schemas, long totalResults, long startIndex, int itemsPerPage,
                                  @JsonProperty("Resources") List<T> resources) {

    public static <T> ScimListResponse<T> of(long totalResults, long startIndex, List<T> resources) {
        return new ScimListResponse<>(List.of(ScimSchemas.LIST_RESPONSE), totalResults, startIndex,
                resources.size(), resources);
    }
}
