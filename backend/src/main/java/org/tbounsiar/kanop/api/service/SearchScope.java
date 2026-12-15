// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Set;
import org.tbounsiar.kanop.api.dto.SearchItemType;

/**
 * Optional narrowing of a global search: one project (by id or key), some item types (null or empty: all),
 * and the page of each group, from 0, of limit items (null: 5).
 */
public record SearchScope(Integer limit, Integer page, Long projectId, String projectKey, Set<SearchItemType> types) {

    public boolean includes(SearchItemType type) {
        return types == null || types.isEmpty() || types.contains(type);
    }
}
